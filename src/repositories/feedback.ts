import { cache } from "react";
import { ercCall, ercList as readHrxList, readOrEmpty, toFeedback, type HrxFile } from "@/lib/hrx-erc";
import { hrxEmployees, visibleEmployeeCodes } from "@/lib/hrx-live";
import type { FeedbackAiSummary, FeedbackMode, FeedbackStatus, ManagerFeedbackRecord } from "@/types";

/** Keeps feedback about the person's own employees only. */
async function mine(rows: ManagerFeedbackRecord[]): Promise<ManagerFeedbackRecord[]> {
  const codes = await visibleEmployeeCodes();
  return rows.filter((f) => codes.has(f.employeeCode));
}

const byName = (a: ManagerFeedbackRecord, b: ManagerFeedbackRecord) =>
  (a.employeeName ?? "").localeCompare(b.employeeName ?? "");

/**
 * GET /api/v1/erc/feedback?cycle=: a cycle's feedback. Without a manager code HRX returns the
 * person's own entries (own_team) or everyone's (any_team). manager_code needs any_team.
 */
export const listFeedbackForCycle = cache(
  async (cycle: string, managerCode?: string): Promise<ManagerFeedbackRecord[]> => {
    const rows = await readOrEmpty("feedback", async () =>
      (await ercList("/api/v1/erc/feedback", managerCode ? { cycle, manager_code: managerCode } : { cycle })).map(
        toFeedback,
      ),
    );
    return (await mine(rows)).sort(byName);
  },
);

/** One employee's submitted feedback, newest first (history page). */
export async function listFeedbackForEmployee(code: string): Promise<ManagerFeedbackRecord[]> {
  const rows = await readOrEmpty("employee feedback", async () =>
    (await ercList("/api/v1/erc/feedback", { employee_code: code, status: "Submitted" })).map(toFeedback),
  );
  return (await mine(rows)).sort((a, b) => b.feedbackDate.localeCompare(a.feedbackDate));
}

/**
 * PUT /api/v1/erc/feedback: creates or updates the (employee, manager, cycle) entry.
 * HRX refuses a submitted entry (409) and someone outside the manager's team (403).
 */
export async function saveFeedback(
  input: {
    employeeCode: string;
    managerCode?: string;
    cycle: string;
    mode: FeedbackMode;
    body: string;
    language: string | null;
    hasAudio: boolean;
    status: FeedbackStatus;
    aiSummary: FeedbackAiSummary | null;
  },
  files: HrxFile[],
): Promise<ManagerFeedbackRecord> {
  return toFeedback(
    await ercCall("PUT", "/api/v1/erc/feedback", {
      employee_code: input.employeeCode,
      ...(input.managerCode ? { manager_code: input.managerCode } : {}),
      cycle: input.cycle,
      mode: input.mode,
      body: input.body,
      language: input.language,
      has_audio: input.hasAudio,
      status: input.status,
      ai_summary: input.aiSummary,
      attachments: files,
    }),
  );
}

/** Reads an HRX list while the person's employee list (needed to filter it) loads at the same time. */
function ercList(...args: Parameters<typeof readHrxList>) {
  void hrxEmployees();
  return readHrxList(...args);
}
