import { cache } from "react";
import { ercCall, ercList as readHrxList, readOrEmpty, toFollowup, type HrxFile } from "@/lib/hrx-erc";
import { hrxEmployees, onlyMyEmployees } from "@/lib/hrx-live";
import type { FollowupRecord } from "@/types";

/** GET /api/v1/erc/followups: every follow-up the signed-in person may see, by target date. */
export const listFollowups = cache(async (): Promise<FollowupRecord[]> => {
  const rows = await readOrEmpty("follow-ups", async () => (await ercList("/api/v1/erc/followups")).map(toFollowup));
  return (await onlyMyEmployees(rows)).sort((a, b) => a.targetDate.localeCompare(b.targetDate) || a.id.localeCompare(b.id));
});

/** One employee's follow-ups, latest target first (history page). */
export async function listFollowupsForEmployee(code: string): Promise<FollowupRecord[]> {
  const rows = await readOrEmpty("employee follow-ups", async () =>
    (await ercList("/api/v1/erc/followups", { employee_code: code })).map(toFollowup),
  );
  return (await onlyMyEmployees(rows)).sort((a, b) => b.targetDate.localeCompare(a.targetDate));
}

/** POST /api/v1/erc/followups/{id}/close with the closing note and file details. */
export async function closeFollowup(id: string, note: string, files: HrxFile[]): Promise<FollowupRecord> {
  return toFollowup(
    await ercCall("POST", `/api/v1/erc/followups/${encodeURIComponent(id)}/close`, { note, attachments: files }),
  );
}

/** Reads an HRX list while the person's employee list (needed to filter it) loads at the same time. */
function ercList(...args: Parameters<typeof readHrxList>) {
  void hrxEmployees();
  return readHrxList(...args);
}
