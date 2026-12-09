import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  HrxError,
  hrxEnabled,
  hrxLogin,
  hrxLogout,
  hrxPermissions,
  type HrxAuthorization,
  type HrxIdentity,
} from "@/lib/hrx-server";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { setHrxAccess, upsertHrxUser } from "@/repositories/users";
import type { UserRole } from "@/types";

/** Shown on the login page; `code` says why sign-in failed. */
export class SignInError extends CredentialsSignin {
  constructor(code: "invalid" | "no_access" | "hrx_down" | "hrx_config" | "launch") {
    super();
    this.code = code;
  }
}

/** How often a signed-in HRX user's role and permissions are re-read from HRX. */
const HRX_RECHECK_MS = (Number(process.env.HRX_RECHECK_SECONDS) || 300) * 1000;

const credentialsSchema = z.object({
  email: z.string().trim().min(1).max(200), // HRX work email or employee code; local accounts use email
  password: z.string().min(1).max(500),
});

type SignedIn = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  managerCode: string | null;
  permissions: string[];
  hrxToken: string | null;
};

/** Saves the HRX employee as an ERC account and returns the session user. */
async function fromHrx(token: string, identity: HrxIdentity, a: HrxAuthorization): Promise<SignedIn> {
  if (!a.permissions.length) throw new SignInError("no_access"); // [] means no access, never "role defaults"
  const id = await upsertHrxUser({
    employeeCode: identity.employeeCode,
    email: identity.email,
    name: identity.name,
    role: a.role,
    roleName: a.roleName,
    managerCode: a.managerCode ?? (a.role === "MANAGER" ? identity.employeeCode : null),
    permissions: a.permissions,
    active: true,
  });
  return {
    id,
    email: identity.email,
    name: identity.name,
    role: a.role,
    managerCode: a.managerCode ?? (a.role === "MANAGER" ? identity.employeeCode : null),
    permissions: a.permissions,
    hrxToken: token,
  };
}

/** Local password sign-in. While HRX is connected only local ADMIN accounts may use it (break-glass). */
async function fromLocal(email: string, password: string, adminOnly: boolean): Promise<SignedIn | null> {
  const { rows } = await query<{
    id: string;
    email: string;
    name: string;
    password_hash: string;
    role: UserRole;
    manager_code: string | null;
    is_active: boolean;
    hrx: boolean;
  }>(
    `SELECT u.id, u.email, u.name, u.password_hash, u.role, u.manager_code, u.is_active,
            EXISTS (SELECT 1 FROM employee_relations_user_hrx h WHERE h.user_id = u.id) AS hrx
       FROM employee_relations_users u WHERE lower(u.email) = lower($1) LIMIT 1`,
    [email],
  ).catch(() =>
    // 004_hrx_auth.sql not applied yet: no account is HRX-managed
    query<{ id: string; email: string; name: string; password_hash: string; role: UserRole; manager_code: string | null; is_active: boolean; hrx: boolean }>(
      `SELECT id, email, name, password_hash, role, manager_code, is_active, FALSE AS hrx
         FROM employee_relations_users WHERE lower(email) = lower($1) LIMIT 1`,
      [email],
    ),
  );
  const user = rows[0];
  if (!user || !user.is_active || user.hrx) return null;
  if (adminOnly && user.role !== "ADMIN") return null;
  if (!(await bcrypt.compare(password, user.password_hash))) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    managerCode: user.manager_code,
    permissions: ROLE_PERMISSIONS[user.role],
    hrxToken: null,
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      id: "credentials",
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) throw new SignInError("invalid");
        const { email, password } = parsed.data;

        if (!hrxEnabled()) {
          const local = await fromLocal(email, password, false);
          if (!local) throw new SignInError("invalid");
          return local;
        }

        // HRX ERP is the source of truth: it checks the password, the ERC role and permissions.
        let reason: SignInError;
        try {
          const s = await hrxLogin(email, password);
          return await fromHrx(s.token, s.identity, s.authorization);
        } catch (error) {
          if (error instanceof SignInError) throw error;
          const kind = error instanceof HrxError ? error.kind : "unavailable";
          reason = new SignInError(
            kind === "forbidden"
              ? "no_access"
              : kind === "not_found"
                ? "hrx_config"
                : kind === "unavailable" || kind === "bad_response"
                  ? "hrx_down"
                  : "invalid",
          );
        }
        // Break-glass: a local administrator can still sign in when HRX refuses or is down.
        const admin = await fromLocal(email, password, true);
        if (admin) return admin;
        throw reason;
      },
    }),
    Credentials({
      // HRX hands over an ERC token when an employee opens ERC from HRX (see /api/hrx/launch).
      id: "hrx-token",
      name: "HRX",
      credentials: { token: { type: "text" } },
      async authorize(raw) {
        const token = typeof raw?.token === "string" ? raw.token.trim() : "";
        if (!hrxEnabled() || !token || token.length > 4096) throw new SignInError("launch");
        try {
          const { identity, authorization } = await hrxPermissions(token);
          if (!identity) throw new SignInError("launch");
          return await fromHrx(token, identity, authorization);
        } catch (error) {
          if (error instanceof SignInError) throw error;
          throw new SignInError(error instanceof HrxError && error.kind === "unavailable" ? "hrx_down" : "launch");
        }
      },
    }),
  ],
  events: {
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      if (token?.hrxToken) await hrxLogout(token.hrxToken);
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as SignedIn;
        token.id = u.id;
        token.role = u.role;
        token.managerCode = u.managerCode;
        token.permissions = u.permissions;
        token.hrxToken = u.hrxToken;
        token.hrxCheckedAt = Date.now();
        return token;
      }
      if (!token.id) return null;

      // HRX users: re-read role and permissions from HRX every few minutes. 401/403 = revoked.
      if (token.hrxToken && Date.now() - (token.hrxCheckedAt ?? 0) > HRX_RECHECK_MS) {
        try {
          const { authorization } = await hrxPermissions(token.hrxToken);
          if (!authorization.permissions.length) return null;
          const managerCode = authorization.managerCode ?? token.managerCode ?? null;
          await setHrxAccess(token.id, { ...authorization, managerCode });
          token.role = authorization.role;
          token.permissions = authorization.permissions;
          token.managerCode = managerCode;
          token.hrxCheckedAt = Date.now();
        } catch (error) {
          if (error instanceof HrxError && (error.kind === "auth" || error.kind === "forbidden")) return null;
          // HRX briefly unreachable: keep the session and try again on the next request.
        }
      }

      // Every request: the ERC account must still be active (users sync or Admin can disable it).
      try {
        const { rows } = await query<{
          name: string;
          role: UserRole;
          manager_code: string | null;
          is_active: boolean;
          permissions: string[] | null;
        }>(
          `SELECT u.name, u.role, u.manager_code, u.is_active, h.permissions
             FROM employee_relations_users u
             LEFT JOIN employee_relations_user_hrx h ON h.user_id = u.id
            WHERE u.id = $1`,
          [token.id],
        );
        const account = rows[0];
        if (!account || !account.is_active) return null; // signed out
        token.name = account.name;
        token.role = account.role;
        token.managerCode = account.manager_code;
        token.permissions = account.permissions ?? ROLE_PERMISSIONS[account.role];
        if (!token.permissions.length) return null;
      } catch {
        // Database briefly unreachable (or 004 not applied): keep the current session.
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as UserRole;
        session.user.managerCode = (token.managerCode as string | null) ?? null;
        session.user.permissions = token.permissions ?? ROLE_PERMISSIONS[token.role as UserRole];
        session.user.hrx = !!token.hrxToken;
        // The HRX token itself never leaves the encrypted session cookie.
      }
      return session;
    },
  },
});
