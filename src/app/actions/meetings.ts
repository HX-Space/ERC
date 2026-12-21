"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { can } from "@/lib/rbac";
import { createMeeting } from "@/repositories/meetings";
import { htmlToText } from "@/lib/rich-text";
import { cleanRichText } from "@/lib/rich-text-server";
import { hasPulseScore } from "@/lib/pulse";
import { MEETING_NEEDS_CONTENT } from "@/lib/constants";
import type { PendingAttachment } from "@/lib/attachments";
import { checkUploads } from "@/lib/attachments-server";
import { hrxFailure } from "@/lib/hrx-erc";
import type { CreateMeetingInput, MeetingChannel, MeetingType, PulseScores } from "@/types";

export async function createMeetingAction(input: {
  meetingDate: string;
  meetingType: MeetingType;
  channel: MeetingChannel;
  department: string;
  unit: string;
  team: string;
  employeeCodes: string[];
  positive: string;
  risk: string;
  negative: string;
  recommendation: string;
  followUpNote: string;
  pulse: PulseScores | null;
  pulseNote: string;
  aiSummary: string;
  followups: Array<{ item: string; targetDate: string }>;
  attachments?: PendingAttachment[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.meetings.create")) {
    return {
      ok: false,
      error: t("You do not have permission to create meetings.", "ليست لديك صلاحية لإنشاء اجتماعات."),
    };
  }
  if (!input.employeeCodes.length) {
    return { ok: false, error: t("Add at least one employee before saving.", "أضف موظفاً واحداً على الأقل قبل الحفظ.") };
  }
  const clean = {
    positive: cleanRichText(input.positive),
    risk: cleanRichText(input.risk),
    negative: cleanRichText(input.negative),
    recommendation: cleanRichText(input.recommendation),
    followUpNote: cleanRichText(input.followUpNote),
  };
  const hasOutcome = Object.values(clean).some((t) => htmlToText(t).trim());
  const hasPulse = input.meetingType === "Individual" && hasPulseScore(input.pulse);

  const { attachments, ...rest } = input;
  const payload: CreateMeetingInput = {
    ...rest,
    ...clean,
    createdBy: session.user.id,
  };

  let meeting;
  try {
    const { files } = await checkUploads(attachments);
    // Outcomes and pulse are optional, but a meeting with neither needs at least one attachment.
    if (!hasOutcome && !hasPulse && !files.length) {
      return { ok: false, error: t(MEETING_NEEDS_CONTENT.en, MEETING_NEEDS_CONTENT.ar) };
    }
    meeting = await createMeeting(payload, files);
  } catch (error) {
    return { ok: false, error: hrxFailure(error, t) };
  }
  revalidatePath("/meetings");
  revalidatePath("/follow-ups");
  revalidatePath("/employees");
  revalidatePath("/analytics");
  revalidatePath("/dashboard");
  return { ok: true, id: meeting.id };
}
