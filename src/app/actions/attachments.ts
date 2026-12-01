"use server";

import { auth } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import type { AttachmentOwner } from "@/lib/attachments";
import { attachmentsEnabled, canUpload, discardUpload, signUpload } from "@/lib/attachments-server";

type Signature = NonNullable<ReturnType<typeof signUpload>>;

/** A short-lived signature so the browser can upload one file straight to Cloudinary. */
export async function getUploadSignatureAction(
  owner: AttachmentOwner,
): Promise<({ ok: true } & Signature) | { ok: false; error: string }> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !canUpload(session.user.role, owner)) {
    return { ok: false, error: t("You cannot add attachments here.", "لا يمكنك إضافة مرفقات هنا.") };
  }
  const signed = (await attachmentsEnabled()) ? signUpload() : null;
  if (!signed) {
    return { ok: false, error: t("Attachments are not set up yet.", "لم يتم إعداد المرفقات بعد.") };
  }
  return { ok: true, ...signed };
}

/** Deletes an upload removed from a form before it was saved. Linked files are never touched. */
export async function discardUploadAction(publicId: string, resourceType: string): Promise<void> {
  const session = await auth();
  if (!session?.user) return;
  if (!["raw", "image", "video"].includes(resourceType)) return;
  await discardUpload(String(publicId), resourceType);
}
