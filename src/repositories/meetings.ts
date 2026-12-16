import { cache } from "react";
import { ercCall, ercList as readHrxList, readOrEmpty, toMeeting, type HrxFile } from "@/lib/hrx-erc";
import { hrxEmployees, onlyMyEmployees } from "@/lib/hrx-live";
import type { CreateMeetingInput, MeetingRecord } from "@/types";

/** GET /api/v1/erc/meetings: every meeting the signed-in person may see, newest first. */
export const listMeetings = cache(async (search?: string): Promise<MeetingRecord[]> =>
  onlyMyEmployees(
    await readOrEmpty("meetings", async () =>
      (await ercList("/api/v1/erc/meetings", search?.trim() ? { search: search.trim() } : {})).map(toMeeting),
    ),
  ),
);

/** One employee's meetings, oldest first (history page). */
export async function listMeetingsForEmployee(code: string): Promise<MeetingRecord[]> {
  const rows = await readOrEmpty("employee meetings", async () =>
    (await ercList("/api/v1/erc/meetings", { employee_code: code })).map(toMeeting),
  );
  return (await onlyMyEmployees(rows)).sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));
}

const blank = (v: string) => (v.trim() === "—" ? "" : v.trim());

/** POST /api/v1/erc/meetings: the meeting, its follow-ups and file details in one call. */
export async function createMeeting(input: CreateMeetingInput, files: HrxFile[]): Promise<MeetingRecord> {
  const data = await ercCall("POST", "/api/v1/erc/meetings", {
    meeting_date: input.meetingDate,
    meeting_type: input.meetingType,
    channel: input.channel,
    // "—" is ERC's placeholder for an empty field; blank lets HRX fill it from the first employee.
    department: blank(input.department),
    unit: blank(input.unit),
    team: blank(input.team),
    employee_codes: input.employeeCodes,
    positive: input.positive,
    risk: input.risk,
    negative: input.negative,
    recommendation: input.recommendation,
    follow_up_note: input.followUpNote,
    pulse: input.pulse,
    pulse_note: input.pulseNote,
    ai_summary: input.aiSummary,
    followups: input.followups
      .filter((f) => f.item.trim())
      .map((f) => ({ item: f.item.trim(), target_date: f.targetDate })),
    attachments: files,
  });
  return toMeeting(data);
}

/** Reads an HRX list while the person's employee list (needed to filter it) loads at the same time. */
function ercList(...args: Parameters<typeof readHrxList>) {
  void hrxEmployees();
  return readHrxList(...args);
}
