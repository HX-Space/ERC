"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/lib/auth";
import { query } from "@/lib/db";
import { homeFor } from "@/lib/rbac";
import { getT } from "@/lib/i18n-server";
import { signInMessage } from "@/lib/signin-messages";
import type { UserRole } from "@/types";

export async function loginAction(
  _prev: { error?: string } | undefined,
  formData: FormData,
): Promise<{ error?: string }> {
  const t = await getT();
  const email = String(formData.get("email") || "");
  const password = String(formData.get("password") || "");

  try {
    const result = await signIn("credentials", { email, password, redirect: false });
    if (result?.error) return { error: signInMessage(undefined, t) };
  } catch (error) {
    if (error instanceof CredentialsSignin) return { error: signInMessage(error.code, t) };
    if (error instanceof AuthError) return { error: signInMessage(undefined, t) };
    throw error;
  }

  // Open the first page this user may use (HRX users may sign in with their employee code).
  const { rows } = await query<{ role: UserRole; permissions: string[] | null }>(
    `SELECT u.role, h.permissions
       FROM employee_relations_users u
       LEFT JOIN employee_relations_user_hrx h ON h.user_id = u.id
      WHERE u.is_active AND (lower(u.email) = lower($1) OR h.employee_code = upper($1))
      ORDER BY (h.user_id IS NOT NULL) DESC
      LIMIT 1`,
    [email.trim()],
  ).catch(() => ({ rows: [] as { role: UserRole; permissions: string[] | null }[] }));
  redirect(rows[0] ? homeFor(rows[0]) : "/");
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
