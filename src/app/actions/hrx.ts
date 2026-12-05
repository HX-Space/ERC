"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import type { T } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import {
  HrxError,
  fetchAllEmployees,
  fetchEmployeeByCode,
  getSyncState,
  hrxEnabled,
  setSyncState,
  toDirectory,
} from "@/lib/hrx-server";
import { importDirectory } from "@/repositories/employees";

type Result = { ok: true; message: string } | { ok: false; error: string };

const CURSOR = "hrx_employees_cursor";
const LAST_SYNC = "hrx_employees_last_sync";

function refresh() {
  for (const p of ["/directory", "/meetings", "/employees", "/feedback", "/admin", "/dashboard", "/analytics"]) {
    revalidatePath(p);
  }
}

function hrxMessage(error: unknown, t: T): string {
  const kind = error instanceof HrxError ? error.kind : "unavailable";
  switch (kind) {
    case "auth":
      return t("HRX rejected the API username or secret.", "رفض HRX اسم المستخدم أو المفتاح السري.");
    case "forbidden":
      return t(
        "HRX refused this server: check that its IP is allowlisted and the ERC integration is enabled with employees:read.",
        "رفض HRX هذا الخادم: تأكد من إضافة عنوان IP إلى القائمة المسموح بها وتفعيل تكامل ERC بصلاحية employees:read.",
      );
    case "not_found":
      return t("This employee was not found in HRX.", "لم يتم العثور على هذا الموظف في HRX.");
    case "bad_response":
      return t("HRX returned an unexpected response.", "أعاد HRX استجابة غير متوقعة.");
    default:
      return t("HRX is not reachable right now. Try again later.", "تعذر الوصول إلى HRX حالياً. حاول مرة أخرى لاحقاً.");
  }
}

/** Full or incremental pull of every employee from HRX into the directory (admins only). */
export async function syncEmployeesFromHrxAction(opts?: { full?: boolean }): Promise<Result> {
  const t = await getT();
  const session = await auth();
  if (session?.user?.role !== "ADMIN") return { ok: false, error: t("Admin access required.", "تتطلب صلاحية المسؤول.") };
  if (!hrxEnabled()) return { ok: false, error: t("HRX sync is not set up.", "لم يتم إعداد المزامنة مع HRX.") };

  const since = opts?.full ? null : await getSyncState(CURSOR);
  const startedAt = new Date().toISOString();
  try {
    const { rows, cursor } = await fetchAllEmployees(since ?? undefined);
    const { managers, employees } = toDirectory(rows);
    const result = employees.length ? await importDirectory(managers, employees) : { created: 0 };
    await setSyncState(CURSOR, cursor ?? startedAt);
    await setSyncState(LAST_SYNC, startedAt);
    refresh();
    const updated = employees.length - result.created;
    const inactive = employees.filter((e) => e.status === "Inactive").length;
    return {
      ok: true,
      message: employees.length
        ? t(
            `Synced ${employees.length} employees from HRX: ${result.created} new, ${updated} updated, ${inactive} inactive.`,
            `تمت مزامنة ${employees.length} موظف من HRX: ${result.created} جديد، ${updated} محدَّث، ${inactive} غير نشط.`,
          )
        : t("HRX has no changes since the last sync.", "لا توجد تغييرات في HRX منذ آخر مزامنة."),
    };
  } catch (error) {
    return { ok: false, error: hrxMessage(error, t) };
  }
}

/** Refreshes one employee's profile from HRX (admins and ERCs). */
export async function syncEmployeeFromHrxAction(code: string): Promise<Result> {
  const t = await getT();
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "ADMIN" && role !== "ER") return { ok: false, error: t("Not allowed.", "غير مسموح.") };
  if (!hrxEnabled()) return { ok: false, error: t("HRX sync is not set up.", "لم يتم إعداد المزامنة مع HRX.") };
  const clean = String(code ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{1,40}$/.test(clean)) return { ok: false, error: t("Invalid employee code.", "رمز موظف غير صالح.") };

  try {
    const { managers, employees } = toDirectory(await fetchEmployeeByCode(clean));
    await importDirectory(managers, employees);
    refresh();
    const e = employees[0];
    return { ok: true, message: t(`${e?.name ?? clean}'s profile is up to date.`, `تم تحديث ملف ${e?.name ?? clean}.`) };
  } catch (error) {
    return { ok: false, error: hrxMessage(error, t) };
  }
}
