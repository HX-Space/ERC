"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { can } from "@/lib/rbac";
import { closeFollowup } from "@/repositories/followups";
import type { PendingAttachment } from "@/lib/attachments";
import { checkUploads } from "@/lib/attachments-server";
import { hrxFailure } from "@/lib/hrx-erc";
import { withHrxLog } from "@/lib/hrx-log";

async function closeFollowupRun(
  id: string,
  note: string,
  attachments?: PendingAttachment[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.followups.close")) {
    return {
      ok: false,
      error: t("Only ERCs and admins can close follow-ups.", "يقتصر إغلاق المتابعات على ERC والمسؤولين."),
    };
  }
  if (!note.trim()) {
    return { ok: false, error: t("Write a closing note first.", "اكتب ملاحظة الإغلاق أولاً.") };
  }
  try {
    const { files } = await checkUploads(attachments);
    await closeFollowup(id, note.trim(), files);
  } catch (error) {
    return { ok: false, error: hrxFailure(error, t) };
  }
  revalidatePath("/follow-ups");
  revalidatePath("/meetings");
  revalidatePath("/employees");
  revalidatePath("/analytics");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function closeFollowupAction(
  id: string,
  note: string,
  attachments?: PendingAttachment[],
) {
  return withHrxLog(() => closeFollowupRun(id, note, attachments));
}
