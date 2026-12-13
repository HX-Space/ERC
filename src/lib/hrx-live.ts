import { cache } from "react";
import { HrxError, fetchErcEmployees, fetchErcUsers, getSyncState, hrxEnabled, setSyncState, toDirectory } from "@/lib/hrx-server";
import { currentHrxToken } from "@/lib/hrx-session";
import { importDirectory, listEmployees, type DirectoryRow } from "@/repositories/employees";
import { upsertHrxUser } from "@/repositories/users";

/** Why a live read from HRX failed, or null when it worked. */
export type HrxReadIssue = "unavailable" | "denied" | null;

function issueOf(error: unknown): HrxReadIssue {
  const kind = error instanceof HrxError ? error.kind : "unavailable";
  return kind === "auth" || kind === "forbidden" ? "denied" : "unavailable";
}

/**
 * Reads the employees the signed-in person may see from HRX on every page load and
 * refreshes ERC's copy, which meetings and feedback still reference until HRX stores them.
 * If HRX cannot be reached the page shows the last copy. Runs once per request.
 */
export const refreshEmployeesFromHrx = cache(async (): Promise<HrxReadIssue> => {
  if (!hrxEnabled()) return "unavailable";
  const token = await currentHrxToken();
  if (!token) return "denied";
  try {
    const rows = await fetchErcEmployees(token);
    const known = new Map<string, DirectoryRow>(
      (await listEmployees()).map((e) => [
        e.code,
        { code: e.code, name: e.name, title: e.title, department: e.department, unit: e.unit, team: e.team, managerCode: e.managerCode, status: e.status },
      ]),
    );
    const { managers, employees } = toDirectory(rows, known);
    if (employees.length) await importDirectory(managers, employees);
    return null;
  } catch (error) {
    console.warn(`[hrx] live employee read failed: ${error instanceof HrxError ? error.kind : "error"}`);
    return issueOf(error);
  }
});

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
