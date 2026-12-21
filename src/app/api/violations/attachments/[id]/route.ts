import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { HrxError } from "@/lib/hrx-server";
import { violationFileUrl } from "@/repositories/violations";

// Opens a violation's file: HRX checks the person may see violations and returns a short-lived link.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (!can(session.user, "erc.violations.view")) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const { id } = await params;
  try {
    const url = await violationFileUrl(id);
    if (!/^https?:\/\//.test(url)) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const kind = error instanceof HrxError ? error.kind : "unavailable";
    const status = kind === "forbidden" ? 403 : kind === "not_found" ? 404 : kind === "auth" ? 401 : 502;
    return NextResponse.json({ error: "Could not open the file." }, { status });
  }
}
