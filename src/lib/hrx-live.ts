import { cache } from "react";
import { HrxError, fetchErcEmployees, fetchErcUsers, getSyncState, hrxEnabled, setSyncState, toDirectory } from "@/lib/hrx-server";
import { currentHrxToken } from "@/lib/hrx-session";
import { importDirectory, listEmployees, listManagers, type DirectoryRow } from "@/repositories/employees";
import type { EmployeeRecord, ManagerRecord } from "@/types";
import { upsertHrxUser } from "@/repositories/users";

/** Why a live read from HRX failed, or null when it worked. */
export type HrxReadIssue = "unavailable" | "denied" | null;

function issueOf(error: unknown): HrxReadIssue {
  const kind = error instanceof HrxError ? error.kind : "unavailable";
  return kind === "auth" || kind === "forbidden" ? "denied" : "unavailable";
}

export interface HrxEmployees {
  issue: HrxReadIssue;
  employees: EmployeeRecord[];
  managers: ManagerRecord[];
  departments: string[];
  titles: string[];
}

const sortedSet = (values: string[]) => [...new Set(values.filter((v) => v && v !== "—"))].sort();

/**
 * The employees HRX returns for the signed-in person, read when a page opens (once per request).
 * Every list and dropdown on the page is built from this, so a person only sees who HRX allows.
 * ERC's stored copy is refreshed because meetings and feedback still reference it.
 */
export const hrxEmployees = cache(async (): Promise<HrxEmployees> => {
  const empty = (issue: HrxReadIssue): HrxEmployees => ({ issue, employees: [], managers: [], departments: [], titles: [] });
  if (!hrxEnabled()) return empty("unavailable");
  const token = await currentHrxToken();
  if (!token) return empty("denied");
  try {
    const rows = await fetchErcEmployees(token);
    const stored = await listEmployees();
    const known = new Map<string, DirectoryRow>(
      stored.map((e) => [
        e.code,
        { code: e.code, name: e.name, title: e.title, department: e.department, unit: e.unit, team: e.team, managerCode: e.managerCode, status: e.status },
      ]),
    );
    const { managers, employees: fromHrx } = toDirectory(rows, known);
    if (fromHrx.length) await importDirectory(managers, fromHrx);

    const codes = new Set(fromHrx.map((e) => e.code));
    const employees = (await listEmployees()).filter((e) => codes.has(e.code));
    const managerCodes = new Set(employees.map((e) => e.managerCode));
    return {
      issue: null,
      employees,
      managers: (await listManagers()).filter((m) => managerCodes.has(m.code)),
      departments: sortedSet(employees.map((e) => e.department)),
      titles: sortedSet(employees.map((e) => e.title)),
    };
  } catch (error) {
    console.warn(`[hrx] live employee read failed: ${error instanceof HrxError ? error.kind : "error"}`);
    return empty(issueOf(error));
  }
});

/** Codes of the employees HRX returned for the signed-in person (empty if HRX could not be read). */
export async function visibleEmployeeCodes(): Promise<Set<string>> {
  return new Set((await hrxEmployees()).employees.map((e) => e.code));
}

/** Keeps records that involve at least one of the person's employees. */
export async function onlyMyEmployees<R extends { employeeCodes: string[] }>(records: R[]): Promise<R[]> {
  const mine = await visibleEmployeeCodes();
  return records.filter((r) => r.employeeCodes.some((c) => mine.has(c)));
}

const USERS_CURSOR = "hrx_users_cursor";

/** Applies HRX's ERC user changes (role, permissions, revocations) on every Admin page load. */
export const refreshUsersFromHrx = cache(async (): Promise<HrxReadIssue> => {
  if (!hrxEnabled()) return "unavailable";
  const startedAt = new Date().toISOString();
  try {
    const { users, cursor } = await fetchErcUsers((await getSyncState(USERS_CURSOR)) ?? undefined);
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
    }
    await setSyncState(USERS_CURSOR, cursor ?? startedAt);
    return null;
  } catch (error) {
    console.warn(`[hrx] live users read failed: ${error instanceof HrxError ? error.kind : "error"}`);
    return issueOf(error);
  }
});
