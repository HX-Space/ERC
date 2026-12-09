"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import type { T } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import {
  HrxError,
  fetchErcEmployees,
  fetchErcUsers,
  getSyncState,
  hrxEnabled,
  setSyncState,
  toDirectory,
} from "@/lib/hrx-server";
import { currentHrxToken } from "@/lib/hrx-session";
import { can } from "@/lib/rbac";
import { importDirectory, listEmployees, type DirectoryRow } from "@/repositories/employees";
import { upsertHrxUser } from "@/repositories/users";

type Result = { ok: true; message: string } | { ok: false; error: string };

const LAST_SYNC = "hrx_employees_last_sync";
const USERS_CURSOR = "hrx_users_cursor";
const USERS_LAST_SYNC = "hrx_users_last_sync";

function refresh() {
  for (const p of ["/directory", "/meetings", "/employees", "/feedback", "/admin", "/dashboard", "/analytics"]) {
    revalidatePath(p);
  }
}

function hrxMessage(error: unknown, t: T): string {
  const kind = error instanceof HrxError ? error.kind : "unavailable";
  switch (kind) {
    case "auth":
      return t(
        "HRX did not accept the request. Sign out and sign in again with your HRX account.",
        "لم يقبل HRX الطلب. سجّل الخروج ثم سجّل الدخول مرة أخرى بحساب HRX.",
      );
    case "forbidden":
      return t(
        "HRX refused this request: check that ERC's server IP is allowlisted, the ERC integration is enabled, and your HRX role may see these employees.",
        "رفض HRX هذا الطلب: تأكد من إضافة عنوان IP لخادم ERC إلى القائمة المسموح بها، وتفعيل تكامل ERC، وأن دورك في HRX يسمح برؤية هؤلاء الموظفين.",
      );
    case "not_found":
      return t("This employee was not found in HRX.", "لم يتم العثور على هذا الموظف في HRX.");
    case "bad_response":
    case "invalid":
      return t("HRX returned an unexpected response.", "أعاد HRX استجابة غير متوقعة.");
    default:
      return t("HRX is not reachable right now. Try again later.", "تعذر الوصول إلى HRX حالياً. حاول مرة أخرى لاحقاً.");
  }
}

/** Token of the signed-in HRX user; HRX returns only the employees that person may see. */
async function hrxTokenOrError(t: T): Promise<{ token: string } | { error: string }> {
  const token = await currentHrxToken();
  if (token) return { token };
  return {
    error: t(
      "Sign in with your HRX account to sync from HRX (local accounts cannot).",
      "سجّل الدخول بحساب HRX لتتمكن من المزامنة (الحسابات المحلية لا تستطيع ذلك).",
    ),
  };
}

async function existingByCode(): Promise<Map<string, DirectoryRow>> {
  const rows = await listEmployees();
  return new Map(
    rows.map((e) => [
      e.code,
      {
        code: e.code,
        name: e.name,
        title: e.title,
        department: e.department,
        unit: e.unit,
        team: e.team,
        managerCode: e.managerCode,
        status: e.status,
      },
    ]),
  );
}

/** Pulls every employee the signed-in admin can see in HRX (for ERC) into the directory. */
export async function syncEmployeesFromHrxAction(): Promise<Result> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.directory.sync_hrx")) {
    return { ok: false, error: t("You do not have permission to sync from HRX.", "لا تملك صلاحية المزامنة من HRX.") };
  }
  if (!hrxEnabled()) return { ok: false, error: t("HRX sync is not set up.", "لم يتم إعداد المزامنة مع HRX.") };
  const auth_ = await hrxTokenOrError(t);
  if ("error" in auth_) return { ok: false, error: auth_.error };

  const startedAt = new Date().toISOString();
  try {
    const rows = await fetchErcEmployees(auth_.token);
    const { managers, employees } = toDirectory(rows, await existingByCode());
    const result = employees.length ? await importDirectory(managers, employees) : { created: 0 };
    await setSyncState(LAST_SYNC, startedAt);
    refresh();
    const updated = employees.length - result.created;
    return {
      ok: true,
      message: employees.length
        ? t(
            `Synced ${employees.length} employees from HRX: ${result.created} new, ${updated} updated.`,
            `تمت مزامنة ${employees.length} موظف من HRX: ${result.created} جديد، ${updated} محدَّث.`,
          )
        : t("HRX returned no employees for your account.", "لم يُرجع HRX أي موظفين لحسابك."),
    };
  } catch (error) {
    return { ok: false, error: hrxMessage(error, t) };
  }
}

/** Refreshes one employee's profile from HRX. */
export async function syncEmployeeFromHrxAction(code: string): Promise<Result> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.history.sync_profile")) {
    return { ok: false, error: t("Not allowed.", "غير مسموح.") };
  }
  if (!hrxEnabled()) return { ok: false, error: t("HRX sync is not set up.", "لم يتم إعداد المزامنة مع HRX.") };
  const clean = String(code ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{1,40}$/.test(clean)) return { ok: false, error: t("Invalid employee code.", "رمز موظف غير صالح.") };
  const auth_ = await hrxTokenOrError(t);
  if ("error" in auth_) return { ok: false, error: auth_.error };

  try {
    const found = (await fetchErcEmployees(auth_.token, clean)).filter(
      (r) => String(r.employee_code ?? r.code ?? "").trim().toUpperCase() === clean,
    );
    if (!found.length) throw new HrxError("not_found");
    const { managers, employees } = toDirectory(found, await existingByCode());
    await importDirectory(managers, employees);
    refresh();
    const e = employees[0];
    return { ok: true, message: t(`${e?.name ?? clean}'s profile is up to date.`, `تم تحديث ملف ${e?.name ?? clean}.`) };
  } catch (error) {
    return { ok: false, error: hrxMessage(error, t) };
  }
}

/**
 * Pulls who may use ERC, with which role and permissions, from HRX (machine to machine).
 * Users HRX revoked (active:false) are disabled in ERC at once.
 */
export async function syncUsersFromHrxAction(opts?: { full?: boolean }): Promise<Result> {
  const t = await getT();
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.users.manage")) {
    return { ok: false, error: t("Admin access required.", "تتطلب صلاحية المسؤول.") };
  }
  if (!hrxEnabled()) return { ok: false, error: t("HRX sync is not set up.", "لم يتم إعداد المزامنة مع HRX.") };

  const since = opts?.full ? null : await getSyncState(USERS_CURSOR);
  const startedAt = new Date().toISOString();
  try {
    const { users, cursor } = await fetchErcUsers(since ?? undefined);
    let active = 0;
    let revoked = 0;
    for (const u of users) {
      const a = u.authorization;
      await upsertHrxUser({
        employeeCode: u.identity.employeeCode,
        email: u.identity.email,
        name: u.identity.name,
        role: a.role,
        roleName: a.roleName,
        managerCode: a.managerCode ?? (a.role === "MANAGER" ? u.identity.employeeCode : null),
        permissions: a.permissions,
        active: u.active,
      });
      if (u.active) active++;
      else revoked++;
    }
    await setSyncState(USERS_CURSOR, cursor ?? startedAt);
    await setSyncState(USERS_LAST_SYNC, startedAt);
    revalidatePath("/admin");
    return {
      ok: true,
      message: users.length
        ? t(
            `Synced ${users.length} ERC users from HRX: ${active} with access, ${revoked} revoked.`,
            `تمت مزامنة ${users.length} مستخدم من HRX: ${active} لديهم صلاحية، ${revoked} أُلغيت صلاحيتهم.`,
          )
        : t("HRX has no user changes since the last sync.", "لا توجد تغييرات في المستخدمين في HRX منذ آخر مزامنة."),
    };
  } catch (error) {
    return { ok: false, error: hrxMessage(error, t) };
  }
}
