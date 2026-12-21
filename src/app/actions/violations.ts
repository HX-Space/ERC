"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { can } from "@/lib/rbac";
import { HrxError } from "@/lib/hrx-server";
import { hrxFailure } from "@/lib/hrx-erc";
import { isErcStatus, type ViolationDetail } from "@/lib/violations";
import { getViolation, sendErcUpdate } from "@/repositories/violations";

/** Opens one case (report, history, files, earlier violations). */
export async function loadViolationAction(
  code: string,
): Promise<{ ok: true; data: ViolationDetail } | { ok: false; error: string }> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.violations.view")) {
    return { ok: false, error: t("You do not have permission to view violations.", "ليست لديك صلاحية لعرض المخالفات.") };
  }
  try {
    return { ok: true, data: await getViolation(code) };
  } catch (error) {
    return { ok: false, error: hrxFailure(error, t) };
  }
}

/** Sends the ERC decision to HRX, which notifies the head of department and, for a penalty, Payroll. */
export async function sendErcUpdateAction(
  code: string,
  input: { ercStatus: string; note: string; penalty: string },
): Promise<{ ok: true } | { ok: false; error: string; stale?: boolean }> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.violations.update")) {
    return { ok: false, error: t("You do not have permission to update violations.", "ليست لديك صلاحية لتحديث المخالفات.") };
  }
  if (!isErcStatus(input.ercStatus)) {
    return { ok: false, error: t("Choose the new status.", "اختر الحالة الجديدة.") };
  }
  const penalty = input.penalty.trim();
  if (input.ercStatus === "penalty" && !penalty) {
    return { ok: false, error: t("Write the financial penalty.", "اكتب الجزاء المالي.") };
  }
  try {
    await sendErcUpdate(code, { ercStatus: input.ercStatus, note: input.note.trim(), penalty });
  } catch (error) {
    if (error instanceof HrxError && error.kind === "conflict") {
      return {
        ok: false,
        stale: true,
        error: t(
          "This case changed since you opened it. It has been reloaded; check it and try again.",
          "تغيّرت هذه الحالة منذ فتحها. تم تحديثها؛ راجعها وحاول مرة أخرى.",
        ),
      };
    }
    return { ok: false, error: hrxFailure(error, t) };
  }
  revalidatePath("/violations");
  return { ok: true };
}
