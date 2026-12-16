"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getToken } from "next-auth/jwt";
import { signIn, signOut } from "@/lib/auth";
import { homeFor } from "@/lib/rbac";
import { getT } from "@/lib/i18n-server";
import { signInMessage } from "@/lib/signin-messages";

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

  // Open the first page this person may use, read from the session cookie just set.
  const jar = await cookies();
  const token = await getToken({
    req: { headers: new Headers({ cookie: jar.toString() }) },
    secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
    secureCookie: jar.has("__Secure-authjs.session-token") || jar.has("__Secure-authjs.session-token.0"),
  });
  redirect(token?.role ? homeFor({ role: token.role, permissions: token.permissions ?? [] }) : "/");
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
