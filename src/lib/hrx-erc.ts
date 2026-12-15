import { HrxError, call, hasMorePages, nextUrlOf, obj, rowsOf, str, type Json } from "@/lib/hrx-server";
import { currentHrxToken } from "@/lib/hrx-session";
import { htmlToText } from "@/lib/rich-text";
import { cleanRichText } from "@/lib/rich-text-server";
import type { AttachmentView } from "@/lib/attachments";
import type {
  FeedbackAiSummary,
  FollowupRecord,
  ManagerFeedbackRecord,
  MeetingRecord,
  PulseScores,
} from "@/types";

/**
 * Meetings, follow-ups, manager feedback and file details live in HRX ERP
 * (External Systems / ERC). Every call carries the signed-in person's ERC token, so HRX
 * decides what that person may read or change.
 */

const PER_PAGE = 500;
const MAX_PAGES = 50;

async function token(): Promise<string> {
  const t = await currentHrxToken();
  if (!t) throw new HrxError("auth");
  return t;
}

/** GET a list, following HRX pages (per_page 500) until has_more_pages is false. */
export async function ercList(path: string, params: Record<string, string> = {}): Promise<Json[]> {
  const bearer = await token();
  const rows: Json[] = [];
  let url: string | null = null;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const q = new URLSearchParams({ ...params, page: String(page), per_page: String(PER_PAGE) });
    const body = await call(url ?? `${path}?${q}`, { bearer });
    const got = rowsOf(body);
    rows.push(...got);
    url = nextUrlOf(body);
    if (!got.length || (!url && !hasMorePages(body, page, got.length, PER_PAGE))) break;
  }
  return rows;
}

/** One HRX call; returns its `data` object. */
export async function ercCall(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<Json> {
  const res = await call(path, { method, bearer: await token(), body });
  const data = obj(res.data);
  if (!data) throw new HrxError("bad_response");
  return data;
}

/** A list the person may not read (403) is shown as empty; any other failure is logged and shown empty. */
export async function readOrEmpty<T>(what: string, read: () => Promise<T[]>): Promise<T[]> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof HrxError && error.kind === "forbidden")) {
      console.warn(`[hrx] ${what} read failed: ${error instanceof HrxError ? error.kind : "error"}`);
    }
    return [];
  }
}

/* ---------- HRX rows → ERC records ---------- */

const people = (v: unknown) => (Array.isArray(v) ? (v as Json[]) : []);
const day = (v: unknown) => str(v).slice(0, 10);

export function toAttachmentView(a: Json): AttachmentView {
  const type = str(a.resource_type);
  return {
    id: str(a.id),
    name: str(a.original_name) || "file",
    bytes: Number(a.bytes) || 0,
    kind: type === "image" ? "image" : type === "video" ? "audio" : "document",
  };
}

const files = (v: unknown) => people(v).map(toAttachmentView).filter((a) => a.id);

function pulseOf(v: unknown): PulseScores | null {
  const p = obj(v);
  if (!p) return null;
  const one = (x: unknown) => (x === "NO" ? "NO" : typeof x === "number" ? x : null);
  return { c: one(p.c), a: one(p.a), d: one(p.d), i: one(p.i), l: one(p.l), s: one(p.s) };
}

export function toMeeting(m: Json): MeetingRecord {
  const html = (k: string) => (typeof m[k] === "string" ? (m[k] as string) : "");
  const emps = people(m.employees);
  return {
    id: str(m.id),
    meetingDate: day(m.meeting_date),
    createdAt: str(m.created_at),
    meetingType: str(m.meeting_type) === "Group" ? "Group" : "Individual",
    channel: (str(m.channel) || "Face-to-Face") as MeetingRecord["channel"],
    department: str(m.department),
    unit: str(m.unit),
    team: str(m.team),
    // Plain text for analysis (AI, keyword scans); sanitised HTML for display.
    positive: htmlToText(html("positive")),
    risk: htmlToText(html("risk")),
    negative: htmlToText(html("negative")),
    recommendation: htmlToText(html("recommendation")),
    followUpNote: htmlToText(html("follow_up_note")),
    outcomeHtml: {
      positive: cleanRichText(html("positive")),
      risk: cleanRichText(html("risk")),
      negative: cleanRichText(html("negative")),
      recommendation: cleanRichText(html("recommendation")),
      followUpNote: cleanRichText(html("follow_up_note")),
    },
    pulse: pulseOf(m.pulse),
    pulseNote: str(m.pulse_note),
    aiSummary: str(m.ai_summary),
    employeeCodes: emps.map((e) => str(e.employee_code)),
    employeeNames: emps.map((e) => str(e.name)),
    attachments: files(m.attachments),
  };
}

export function toFollowup(f: Json): FollowupRecord {
  const emps = people(f.employees);
  return {
    id: str(f.id),
    meetingId: str(f.meeting_id),
    item: str(f.item),
    targetDate: day(f.target_date),
    status: str(f.status) === "Closed" ? "Closed" : "Open",
    note: str(f.note),
    createdAt: day(f.created_at),
    closedAt: f.closed_at ? day(f.closed_at) : null,
    employeeCodes: emps.map((e) => str(e.employee_code)),
    employeeNames: emps.map((e) => str(e.name)),
    attachments: files(f.attachments),
  };
}

function aiSummaryOf(v: unknown): FeedbackAiSummary | null {
  const s = obj(v);
  if (!s) return null;
  const list = (x: unknown) => (Array.isArray(x) ? x.map(str).filter(Boolean) : []);
  return {
    strengths: list(s.strengths),
    development: list(s.development),
    concerns: list(s.concerns),
    recommendations: list(s.recommendations),
  };
}

export function toFeedback(f: Json): ManagerFeedbackRecord {
  const emp = obj(f.employee) ?? {};
  const status = str(f.status);
  return {
    id: str(f.id),
    employeeCode: str(emp.employee_code),
    managerCode: str(obj(f.manager)?.employee_code),
    cycle: str(f.cycle),
    mode: str(f.mode) === "voice" ? "voice" : "written",
    body: typeof f.body === "string" ? f.body : "",
    language: str(f.language) || null,
    hasAudio: f.has_audio === true,
    status: status === "Submitted" ? "Submitted" : status === "Draft" ? "Draft" : "Pending",
    aiSummary: aiSummaryOf(f.ai_summary),
    feedbackDate: day(f.feedback_date),
    employeeName: str(emp.name) || undefined,
    employeeTitle: str(emp.job_title) || undefined,
    attachments: files(f.attachments),
  };
}

/** File details ERC sends with a save (the file itself stays in ERC's Cloudinary folder). */
export interface HrxFile {
  public_id: string;
  resource_type: string;
  format: string;
  bytes: number;
  original_name: string;
}

/** What to tell the person when HRX refuses or fails a save. HRX's own message wins. */
export function hrxFailure(error: unknown, t: (en: string, ar: string) => string): string {
  if (error instanceof HrxError) {
    if (error.detail) return error.detail;
    if (error.kind === "forbidden") return t("HRX did not allow this action.", "لم يسمح HRX بهذا الإجراء.");
    if (error.kind === "auth") return t("Your HRX session ended. Sign in again.", "انتهت جلسة HRX. سجّل الدخول مرة أخرى.");
    if (error.kind === "conflict") return t("This record was already changed in HRX.", "تم تغيير هذا السجل في HRX بالفعل.");
  }
  return t("HRX ERP is not reachable right now. Try again.", "تعذر الوصول إلى HRX ERP الآن. حاول مرة أخرى.");
}
