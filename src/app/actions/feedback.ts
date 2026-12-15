"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { FEEDBACK_CYCLE } from "@/lib/constants";
import { getT } from "@/lib/i18n-server";
import { saveFeedback } from "@/repositories/feedback";
import { HrxError } from "@/lib/hrx-server";
import { hrxFailure } from "@/lib/hrx-erc";
import { withHrxLog } from "@/lib/hrx-log";
import type { FeedbackAiSummary, FeedbackMode, FeedbackStatus } from "@/types";
import type { PendingAttachment } from "@/lib/attachments";
import { checkUploads } from "@/lib/attachments-server";

async function saveFeedbackRun(input: {
  employeeCode: string;
  managerCode: string;
  mode: FeedbackMode;
  body: string;
  language: string | null;
  hasAudio: boolean;
  status: FeedbackStatus;
  aiSummary: FeedbackAiSummary | null;
  existingId?: string;
  attachments?: PendingAttachment[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const t = await getT();
  const session = await auth();
  if (!session?.user) return { ok: false, error: t("Not signed in.", "لم يتم تسجيل الدخول.") };

  const anyTeam = can(session.user, "erc.feedback.any_team");
  if (!anyTeam && !can(session.user, "erc.feedback.own_team")) {
    return { ok: false, error: t("Only managers can submit feedback.", "يمكن للمديرين إرسال الملاحظات فقط.") };
  }

  const managerCode =
    anyTeam ? input.managerCode : session.user.managerCode;
  if (!managerCode) {
    return {
      ok: false,
      error: t("No manager profile linked to this account.", "لا يوجد ملف مدير مرتبط بهذا الحساب."),
    };
  }
  if (!anyTeam && managerCode !== input.managerCode) {
    return {
      ok: false,
      error: t("You can only submit feedback for your own team.", "يمكنك إرسال الملاحظات لفريقك فقط."),
    };
  }
  if (input.status !== "Draft" && input.status !== "Submitted") {
    return { ok: false, error: t("Unknown feedback status.", "حالة الملاحظات غير معروفة.") };
  }
  if (!input.body.trim()) {
    return { ok: false, error: t("Add feedback text before saving.", "أضف نص الملاحظات قبل الحفظ.") };
  }

  // HRX checks the employee is in this manager's team (403) and that the entry is not submitted yet (409).
  try {
    const { files } = await checkUploads(input.attachments);
    await saveFeedback(
      {
        employeeCode: input.employeeCode,
        managerCode: anyTeam ? managerCode : undefined,
        cycle: FEEDBACK_CYCLE,
        mode: input.mode,
        body: input.body,
        language: input.language,
        hasAudio: input.hasAudio,
        status: input.status,
        aiSummary: input.aiSummary,
      },
      files,
    );
  } catch (error) {
    if (error instanceof HrxError && error.kind === "conflict") {
      return {
        ok: false,
        error: t(
          "Feedback for this employee was already submitted this cycle.",
          "تم إرسال ملاحظات هذا الموظف في هذه الدورة بالفعل.",
        ),
      };
    }
    return { ok: false, error: hrxFailure(error, t) };
  }

  revalidatePath("/feedback");
  revalidatePath("/employees");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function saveFeedbackAction(input: Parameters<typeof saveFeedbackRun>[0]) {
  return withHrxLog(() => saveFeedbackRun(input));
}
