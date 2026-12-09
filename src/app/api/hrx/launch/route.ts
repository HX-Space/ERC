import { CredentialsSignin } from "next-auth";
import { NextResponse } from "next/server";
import { signIn } from "@/lib/auth";

/**
 * Landing point when an employee opens ERC from HRX ERP.
 *
 * HRX sends the ERC access token it issued for this employee (POST form field `token`, or
 * `?token=` on a GET link) and optionally `next` (an ERC path such as /meetings). ERC checks
 * the token with HRX (GET /api/v1/erc/permissions), takes the role and permissions from HRX,
 * starts the ERC session and opens the page. The token is never put in the address bar of
 * the page the user lands on.
 */
async function launch(request: Request, token: string, next: string) {
  const to = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.url), 303);
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  };
  // Only same-site paths: never an open redirect.
  const safeNext = /^\/(?!\/)[\w\-/?=&%.]*$/.test(next) ? next : "/";
  try {
    await signIn("hrx-token", { token, redirect: false });
  } catch (error) {
    const code = error instanceof CredentialsSignin ? error.code : "launch";
    return to(`/login?error=${encodeURIComponent(code || "launch")}`);
  }
  return to(safeNext);
}

export async function POST(request: Request) {
  let token = "";
  let next = "/";
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const body = (await request.json()) as { token?: unknown; next?: unknown };
      token = typeof body.token === "string" ? body.token : "";
      next = typeof body.next === "string" ? body.next : "/";
    } else {
      const form = await request.formData();
      token = String(form.get("token") ?? "");
      next = String(form.get("next") ?? "/");
    }
  } catch {
    /* empty or malformed body: treated as a missing token */
  }
  return launch(request, token, next);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  return launch(request, url.searchParams.get("token") ?? "", url.searchParams.get("next") ?? "/");
}
