import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAttachment, signedDownloadUrl } from "@/lib/attachments-server";

// Opens an attachment: HRX checks whether this person may open the record it belongs to,
// then ERC redirects to a Cloudinary link that expires after 5 minutes. Files are never public.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const { id } = await params;
  const a = await getAttachment(id);
  if (a === "forbidden") return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (!a) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const url = signedDownloadUrl(a);
  if (!url) return NextResponse.json({ error: "Attachments are not set up." }, { status: 503 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
