import { query } from "@/lib/db";
import type { DirectoryRow } from "@/repositories/employees";
import type { ManagerRecord } from "@/types";

/**
 * HRX "External Integrations (MRB / ERC)" employee directory API.
 * GET {HRX_API_BASE_URL}/api/v1/integrations/employees, HTTP Basic auth.
 * HRX also only accepts requests from allowlisted source IPs (403 otherwise).
 * Server only: the credentials never reach the browser.
 */

const TIMEOUT_MS = 20_000;
const MAX_PAGES = 200;
const UNASSIGNED: ManagerRecord = { code: "HRX-UNASSIGNED", name: "Unassigned", title: "—" };

export function hrxConfig() {
  const base = process.env.HRX_API_BASE_URL?.trim().replace(/\/+$/, "");
  const username = process.env.HRX_API_USERNAME;
  const secret = process.env.HRX_API_SECRET;
  if (!base || !username || !secret) return null;
  return { base, auth: `Basic ${Buffer.from(`${username}:${secret}`).toString("base64")}` };
}

export const hrxEnabled = () => hrxConfig() !== null;

export class HrxError extends Error {
  constructor(public kind: "auth" | "forbidden" | "not_found" | "unavailable" | "bad_response") {
    super(kind);
  }
}

type Json = Record<string, unknown>;

async function getJson(url: string): Promise<Json> {
  const cfg = hrxConfig();
  if (!cfg) throw new HrxError("unavailable");
  // Never follow links to another host (they would receive our credentials).
  if (new URL(url).origin !== new URL(cfg.base).origin) throw new HrxError("bad_response");
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: cfg.auth, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HrxError("unavailable");
  }
  if (res.status === 401) throw new HrxError("auth");
  if (res.status === 403) throw new HrxError("forbidden");
  if (res.status === 404) throw new HrxError("not_found");
  if (!res.ok) throw new HrxError("unavailable");
  try {
    return (await res.json()) as Json;
  } catch {
    throw new HrxError("bad_response");
  }
}

function employeesUrl(params: Record<string, string | undefined>) {
  const cfg = hrxConfig();
  if (!cfg) throw new HrxError("unavailable");
  const url = new URL(`${cfg.base}/api/v1/integrations/employees`);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  return url.toString();
}

/* ---------- Response shape (tolerant: the body is not formally documented) ---------- */

function rowsOf(body: Json): Json[] {
  for (const v of [body.data, body.employees, body.items, (body.data as Json | undefined)?.data, body]) {
    if (Array.isArray(v)) return v as Json[];
  }
  if (body.employee && typeof body.employee === "object") return [body.employee as Json];
  return [];
}

function nextUrlOf(body: Json): string | null {
  const p = (body.pagination ?? body.meta ?? {}) as Json;
  const links = (body.links ?? {}) as Json;
  const next = p.next_page_url ?? body.next_page_url ?? links.next ?? p.next;
  return typeof next === "string" && next ? next : null;
}

function cursorOf(body: Json): string | null {
  const meta = (body.meta ?? {}) as Json;
  const v = meta.generated_at ?? body.generated_at;
  return typeof v === "string" && v ? v : null;
}

/* ---------- Field mapping (one place to adjust once a real sample is confirmed) ---------- */

function str(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (typeof v === "object") {
    const o = v as Json;
    return str(o.name ?? o.title ?? o.label ?? o.en ?? "");
  }
  return "";
}

function first(o: Json, ...keys: string[]): unknown {
  for (const k of keys) {
    const v = k.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Json)[part] : undefined), o);
    if (v != null && v !== "") return v;
  }
  return undefined;
}

const orDash = (s: string) => s || "—";

export function toDirectory(raw: Json[]): { managers: ManagerRecord[]; employees: DirectoryRow[] } {
  const managers = new Map<string, ManagerRecord>();
  const employees: DirectoryRow[] = [];
  for (const e of raw) {
    const code = str(first(e, "employee_code", "employeeCode", "code", "employee_id", "employeeId", "id")).toUpperCase();
    const name = str(first(e, "name", "full_name", "fullName", "name_en", "display_name"));
    if (!code || !name) continue;

    const mgr = first(e, "manager", "direct_manager", "line_manager") as Json | undefined;
    // Prefer the manager's own employee code (nested object or *_code field) over a bare numeric id.
    const mgrCode = (
      str(mgr && typeof mgr === "object" ? first(mgr, "employee_code", "employeeCode", "code", "employee_id", "employeeId") : undefined) ||
      str(first(e, "manager_code", "managerCode", "manager_employee_code", "managerId", "manager_id"))
    ).toUpperCase();
    let managerCode = UNASSIGNED.code;
    if (mgrCode) {
      managerCode = mgrCode;
      const prev = managers.get(mgrCode);
      managers.set(mgrCode, {
        code: mgrCode,
        name: str(mgr && first(mgr, "name", "full_name", "fullName")) || str(first(e, "manager_name", "managerName")) || prev?.name || mgrCode,
        title: str(mgr && first(mgr, "job_title", "jobTitle", "title", "position")) || prev?.title || "—",
      });
    } else {
      managers.set(UNASSIGNED.code, UNASSIGNED);
    }

    const status = str(first(e, "employment_status", "employmentStatus", "status")).toLowerCase();
    employees.push({
      code,
      name,
      title: orDash(str(first(e, "job_title", "jobTitle", "title", "position", "designation"))),
      department: orDash(str(first(e, "department", "department_name", "departmentName"))),
      unit: orDash(str(first(e, "unit", "unit_name", "unitName", "section", "project"))),
      team: orDash(str(first(e, "team", "team_name", "teamName"))),
      managerCode,
      status: status === "active" || status === "" ? "Active" : "Inactive",
    });
  }
  // A manager who is also an employee keeps their own title/name from their employee row.
  for (const emp of employees) {
    const m = managers.get(emp.code);
    if (m) managers.set(emp.code, { code: emp.code, name: emp.name, title: emp.title });
  }
  return { managers: [...managers.values()], employees };
}

/* ---------- Fetching ---------- */

export async function fetchAllEmployees(updatedSince?: string) {
  let url: string | null = employeesUrl({ per_page: "200", updated_since: updatedSince });
  const rows: Json[] = [];
  let cursor: string | null = null;
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const body = await getJson(url);
    rows.push(...rowsOf(body));
    if (page === 0) cursor = cursorOf(body);
    url = nextUrlOf(body);
  }
  return { rows, cursor };
}

export async function fetchEmployeeByCode(code: string) {
  const body = await getJson(employeesUrl({ employee_code: code }));
  const rows = rowsOf(body).filter((r) => str(first(r, "employee_code", "employeeCode", "code", "employee_id", "employeeId", "id")).toUpperCase() === code.toUpperCase());
  if (!rows.length) throw new HrxError("not_found");
  return rows;
}

/* ---------- Sync state (optional table from 003_hrx_sync.sql) ---------- */

export async function getSyncState(key: string): Promise<string | null> {
  try {
    const { rows } = await query<{ value: string }>(`SELECT value FROM employee_relations_sync_state WHERE key = $1`, [key]);
    return rows[0]?.value ?? null;
  } catch {
    return null; // table not created yet: behave as "never synced"
  }
}

export async function setSyncState(key: string, value: string): Promise<void> {
  try {
    await query(
      `INSERT INTO employee_relations_sync_state (key, value, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value],
    );
  } catch {
    /* table not created yet: sync still works, always as a full pull */
  }
}

/** ISO time of the last successful full or incremental sync, or null. */
export const lastHrxSync = () => getSyncState("hrx_employees_last_sync");
