import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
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
  email: z.string().trim().min(1).max(200), // HRX work email or employee code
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

/**
 * The session user, built from what HRX returned. It is kept only in the encrypted session
 * cookie, so pages never ask HRX (or a database) who the person is again.
 */
function fromHrx(token: string, identity: HrxIdentity, a: HrxAuthorization): SignedIn {
  if (!a.permissions.length) throw new SignInError("no_access"); // [] means no access, never "role defaults"
  return {
    id: identity.employeeCode,
    email: identity.email,
    name: identity.name,
    role: a.role,
    managerCode: a.managerCode ?? (a.role === "MANAGER" ? identity.employeeCode : null),
    permissions: a.permissions,
    hrxToken: token,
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

        if (!hrxEnabled()) throw new SignInError("hrx_config");

        // HRX ERP is the source of truth: it checks the password, the ERC role and permissions.
        try {
          const s = await hrxLogin(email, password);
          return fromHrx(s.token, s.identity, s.authorization);
        } catch (error) {
          if (error instanceof SignInError) throw error;
          const kind = error instanceof HrxError ? error.kind : "unavailable";
          throw new SignInError(
            kind === "forbidden"
              ? "no_access"
              : kind === "not_found"
                ? "hrx_config"
                : kind === "unavailable" || kind === "bad_response"
                  ? "hrx_down"
                  : "invalid",
          );
        }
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
          return fromHrx(token, identity, authorization);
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
      if (!token.id || !token.hrxToken) return null; // sessions from before HRX sign-in are signed out

      // Role and permissions live in the cookie and are re-read from HRX every few minutes,
      // not on every request. 401/403 or no permissions = access removed in HRX: signed out.
      if (Date.now() - (token.hrxCheckedAt ?? 0) > HRX_RECHECK_MS) {
        try {
          const { identity, authorization } = await hrxPermissions(token.hrxToken);
          if (!authorization.permissions.length) return null;
          if (identity?.name) token.name = identity.name;
          token.role = authorization.role;
          token.permissions = authorization.permissions;
          token.managerCode = authorization.managerCode ?? token.managerCode ?? null;
          token.hrxCheckedAt = Date.now();
        } catch (error) {
          if (error instanceof HrxError && (error.kind === "auth" || error.kind === "forbidden")) return null;
          // HRX briefly unreachable: keep the session and try again on the next request.
        }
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
