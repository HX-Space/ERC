import { cache } from "react";
import { HrxError, fetchErcEmployees, fetchErcUsers, hrxEnabled, toDirectory } from "@/lib/hrx-server";
import { currentHrxToken } from "@/lib/hrx-session";
import type { EmployeeRecord, ManagerRecord, UserRecord } from "@/types";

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
 * Built in memory from HRX's answer: nothing is read from or written to ERC's database here.
 */
export const hrxEmployees = cache(async (): Promise<HrxEmployees> => {
  const empty = (issue: HrxReadIssue): HrxEmployees => ({ issue, employees: [], managers: [], departments: [], titles: [] });
  if (!hrxEnabled()) return empty("unavailable");
  const token = await currentHrxToken();
  if (!token) return empty("denied");
  try {
    const { managers: allManagers, employees: rows } = toDirectory(await fetchErcEmployees(token));
    const managerName = new Map(allManagers.map((m) => [m.code, m.name]));
    const employees: EmployeeRecord[] = rows
      .map((e) => ({ ...e, managerName: managerName.get(e.managerCode) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const managerCodes = new Set(employees.map((e) => e.managerCode));
    return {
      issue: null,
      employees,
      managers: allManagers.filter((m) => managerCodes.has(m.code)).sort((a, b) => a.name.localeCompare(b.name)),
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

/** The ERC users HRX has assigned, read from HRX each time Admin opens. */
export async function hrxUsers(): Promise<{ issue: HrxReadIssue; users: UserRecord[] }> {
  if (!hrxEnabled()) return { issue: "unavailable", users: [] };
  try {
    const { users } = await fetchErcUsers();
    return {
      issue: null,
      users: users
        .map(({ identity: i, authorization: a, active }) => ({
          id: i.employeeCode,
          email: i.email,
          name: i.name,
          role: a.role,
          managerCode: a.managerCode ?? (a.role === "MANAGER" ? i.employeeCode : null),
          isActive: active,
        }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    };
  } catch (error) {
    console.warn(`[hrx] live users read failed: ${error instanceof HrxError ? error.kind : "error"}`);
    return { issue: issueOf(error), users: [] };
  }
}
