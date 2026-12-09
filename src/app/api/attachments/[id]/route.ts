import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { query } from "@/lib/db";
import { getAttachment, signedDownloadUrl } from "@/lib/attachments-server";

// Opens an attachment: checks who is asking, then redirects to a Cloudinary link that
// expires after 5 minutes. Files are never public.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const user = session?.user;
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const { id } = await params;
  const a = await getAttachment(id);
  if (!a) return NextResponse.json({ error: "Not found." }, { status: 404 });

  // view_all opens every attachment; feedback holders only their own team's feedback files.
  let allowed = can(user, "erc.attachments.view_all");
  if (!allowed && a.owner_type === "feedback" && can(user, "erc.feedback.any_team")) allowed = true;
  if (!allowed && a.owner_type === "feedback" && can(user, "erc.feedback.own_team") && user.managerCode) {
    const { rows } = await query<{ manager_code: string }>(
      `SELECT manager_code FROM employee_relations_manager_feedback WHERE id = $1`,
      [a.owner_id],
    );
    allowed = rows[0]?.manager_code === user.managerCode;
  }
  if (!allowed) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const url = signedDownloadUrl(a);
  if (!url) return NextResponse.json({ error: "Attachments are not set up." }, { status: 503 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
