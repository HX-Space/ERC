import { getToken } from "next-auth/jwt";
import { headers } from "next/headers";

/**
 * The signed-in user's HRX ERC token, read from the encrypted session cookie on the server.
 * It is never part of the session object sent to the browser. Null for local accounts.
 */
export async function currentHrxToken(): Promise<string | null> {
  const h = await headers();
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  const secureCookie = (h.get("cookie") ?? "").includes("__Secure-authjs.session-token");
  const token = await getToken({ req: { headers: h }, secret, secureCookie });
  return typeof token?.hrxToken === "string" ? token.hrxToken : null;
}
