import { cache } from "react";
import { ercCall, ercList, readOrEmpty } from "@/lib/hrx-erc";
import { obj, str, type Json } from "@/lib/hrx-server";
import {
  isErcStatus,
  type EarlierCase,
  type Named,
  type ViolationCase,
  type ViolationDetail,
  type ViolationFile,
  type ViolationHistoryEntry,
} from "@/lib/violations";

/**
 * Violations referred to ERC. HRX keeps them (the same `viol` requests MRP files); every call carries the
 * signed-in person's ERC token, so HRX decides who may see or update a case. Spec:
 * docs/hrx-erc-violations-request.md.
 */

const BASE = "/api/v1/erc/violations";
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const named = (v: unknown): Named => {
  const o = obj(v);
  return { en: str(o?.name_en ?? o?.name), ar: str(o?.name_ar) };
};

function toCase(r: Json): ViolationCase {
  const emp = obj(r.employee);
  const d = obj(r.data) ?? {};
  const erc = obj(r.erc) ?? {};
  return {
    code: str(r.code),
    ref: str(erc.ref),
    ercStatus: isErcStatus(erc.status) ? erc.status : "received",
    ercNote: str(erc.note),
    employeeCode: str(emp?.employee_code),
    employee: named(emp),
    jobTitle: str(emp?.job_title),
    department: named(r.department),
    unit: named(emp?.unit),
    createdBy: named(r.created_by),
    category: str(d.category),
    sub: str(d.sub),
    subOther: str(d.sub_other),
    date: str(d.date).slice(0, 10),
    scope: str(d.scope),
    severity: str(d.severity),
    description: str(d.description),
    suggested: str(d.suggested_action),
    penalty: str(d.penalty),
    attachmentsCount: Number(r.attachments_count ?? list(r.attachments).length) || 0,
    canUpdate: list(r.allowed_actions).includes("erc-update"),
    submittedAt: str(r.submitted_at ?? r.created_at),
    updatedAt: str(r.updated_at),
  };
}

function toEarlier(r: Json): EarlierCase {
  return { ...toCase(r), type: str(r.type), requestStatus: str(r.status), pct: str(obj(r.data)?.pct) };
}

function toHistory(h: Json): ViolationHistoryEntry {
  return {
    at: str(h.at),
    actor: named(h.actor),
    label: { en: str(h.label_en ?? h.action), ar: str(h.label_ar) },
    ercStatus: isErcStatus(h.erc_status) ? h.erc_status : null,
    note: str(h.note),
  };
}

function toFile(f: Json): ViolationFile {
  return { id: str(f.id), name: str(f.file_name ?? f.name) || "file", size: Number(f.size) || 0 };
}

/** GET /erc/violations: every case this person may see, newest first. */
export const listViolations = cache(async (): Promise<ViolationCase[]> => {
  const rows = await readOrEmpty("violations", async () => (await ercList(BASE)).map(toCase));
  return rows.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
});

/** GET /erc/violations/waiting-count: cases received or under investigation (side menu badge). */
export const violationsWaiting = cache(async (): Promise<number> => {
  try {
    return Number((await ercCall("GET", `${BASE}/waiting-count`)).count) || 0;
  } catch {
    return 0;
  }
});

/** One case with its report, history and files, plus the employee's violations and deductions in the last 6 months. */
export async function getViolation(code: string): Promise<ViolationDetail> {
  const r = await ercCall("GET", `${BASE}/${encodeURIComponent(code)}`);
  const base = toCase(r);
  const d = obj(r.data) ?? {};
  const earlier = base.employeeCode
    ? await readOrEmpty("earlier violations", async () =>
        (
          await ercList(`/api/v1/erc/employees/${encodeURIComponent(base.employeeCode)}/violations`, { months: "6" })
        ).map(toEarlier),
      )
    : [];
  return {
    ...base,
    time: str(d.time),
    place: str(d.place),
    parties: list(d.parties).map((p) => {
      const o = obj(p) ?? {};
      return { code: str(o.employee_code), name: named(o), role: str(o.role) };
    }),
    client: str(d.client),
    clientComplaint: str(d.client_complaint),
    impacts: list(d.impacts).map(str),
    immediate: str(d.immediate_action),
    confronted: str(d.confronted),
    employeeResponse: str(d.employee_response),
    history: list(r.history)
      .map((h) => toHistory(obj(h) ?? {}))
      .sort((a, b) => b.at.localeCompare(a.at)),
    files: list(r.attachments).map((f) => toFile(obj(f) ?? {})),
    earlier: earlier.filter((v) => v.code !== base.code && v.requestStatus !== "draft"),
  };
}

/** POST /erc/violations/{code}/erc-update. HRX refuses with 409 when the case moved or is locked. */
export async function sendErcUpdate(
  code: string,
  input: { ercStatus: string; note: string; penalty: string },
): Promise<void> {
  await ercCall("POST", `${BASE}/${encodeURIComponent(code)}/erc-update`, {
    expected_status: "erc",
    erc_status: input.ercStatus,
    note: input.note,
    penalty: input.ercStatus === "penalty" ? input.penalty : "",
  });
}

/** A short-lived link to one of the case's files. */
export async function violationFileUrl(id: string): Promise<string> {
  return str((await ercCall("GET", `${BASE}/attachments/${encodeURIComponent(id)}`)).url);
}
