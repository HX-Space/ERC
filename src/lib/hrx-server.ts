import { query } from "@/lib/db";
import { recordHrxCall } from "@/lib/hrx-log";
import { isPermission, type Permission } from "@/lib/permissions";
import type { DirectoryRow } from "@/repositories/employees";
import type { ManagerRecord, UserRole } from "@/types";

/**
 * HRX ERP "External Systems / ERC" API. HRX is the source of truth for who may use ERC,
 * with which role and permissions.
 *
 *  POST /api/v1/erc/login          Basic (integration) + employee username/password → ERC token
 *  GET  /api/v1/erc/permissions    Bearer ERC token → live role + effective permissions
 *  GET  /api/v1/erc/employees      Bearer ERC token → employees that person may see
 *  POST /api/v1/erc/logout         Bearer ERC token → revokes that token only
 *  GET  /api/v1/integrations/erc-users   Basic (integration, users:sync) → assigned users
 *
 * HRX only accepts allowlisted source IPs. Server only: no credential or token reaches the browser.
 */

const TIMEOUT_MS = 20_000;
const MAX_PAGES = 500;
const PER_PAGE = 100;
const UNASSIGNED: ManagerRecord = { code: "HRX-UNASSIGNED", name: "Unassigned", title: "—" };
const ROLES: readonly UserRole[] = ["ADMIN", "ER", "HR", "MANAGER"];

export function hrxConfig() {
  const base = process.env.HRX_API_BASE_URL?.trim().replace(/\/+$/, "");
  const username = process.env.HRX_API_USERNAME;
  const secret = process.env.HRX_API_SECRET;
  if (!base || !username || !secret) return null;
  return { base, basic: `Basic ${Buffer.from(`${username}:${secret}`).toString("base64")}` };
}

export const hrxEnabled = () => hrxConfig() !== null;

export type HrxErrorKind = "auth" | "forbidden" | "not_found" | "conflict" | "invalid" | "unavailable" | "bad_response";

export class HrxError extends Error {
  /** HRX's own message (e.g. a validation error), safe to show the person. */
  constructor(public kind: HrxErrorKind, public detail = "") {
    super(kind);
  }
}

export type Json = Record<string, unknown>;
export const obj = (v: unknown): Json | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined);

export async function call(
  pathOrUrl: string,
  opts: { method?: "GET" | "POST" | "PUT"; bearer?: string; body?: unknown } = {},
): Promise<Json> {
  const cfg = hrxConfig();
  if (!cfg) throw new HrxError("unavailable");
  const url = pathOrUrl.startsWith("http") ? pathOrUrl : `${cfg.base}${pathOrUrl}`;
  // Never send credentials or tokens to another host (e.g. a pagination link pointing elsewhere).
  if (new URL(url).origin !== new URL(cfg.base).origin) throw new HrxError("bad_response");
  const method = opts.method ?? "GET";
  const shown = new URL(url);
  const logged = `${shown.pathname}${shown.search}`; // what the HRX log shows (no host, no token)
  const started = Date.now();
  const log = (status: number | null, response?: unknown) =>
    recordHrxCall({ method, url: logged, status, ms: Date.now() - started, request: opts.body, response });
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: opts.bearer ? `Bearer ${opts.bearer}` : cfg.basic,
        Accept: "application/json",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    log(null, { error: error instanceof Error ? error.name : "error" });
    throw new HrxError("unavailable");
  }
  let detail = "";
  if (!res.ok) {
    // HRX's own error text (e.g. "Invalid integration credentials.") tells the causes apart.
    const errorBody: Json | null = await res.json().catch(() => null);
    if (errorBody) {
      const firstError = Object.values(obj(errorBody.errors) ?? {}).flat()[0];
      detail = str(firstError ?? errorBody.msg ?? errorBody.message ?? errorBody.error).slice(0, 200);
    }
    log(res.status, errorBody ?? "(not JSON)");
  }
  if (res.status === 401) throw new HrxError("auth", detail);
  if (res.status === 403) throw new HrxError("forbidden", detail);
  if (res.status === 404) throw new HrxError("not_found", detail);
  if (res.status === 409) throw new HrxError("conflict", detail);
  if (res.status === 422) throw new HrxError("invalid", detail);
  if (!res.ok) throw new HrxError("unavailable", detail);
  try {
    const body = (await res.json()) as Json;
    log(res.status, body);
    return body;
  } catch {
    log(res.status, "(not JSON)");
    throw new HrxError("bad_response");
  }
}

/** Logs which fields a response had (names only, never values) when ERC cannot read it. */
function logShape(where: string, data: Json) {
  const keys = (o: unknown) => Object.keys(obj(o) ?? {}).join(",");
  console.warn(
    `[hrx] ${where}: unexpected response. data keys: ${keys(data)} | employee keys: ${keys(data.employee)} | authorization keys: ${keys(data.authorization)}`,
  );
}

/* ---------- Small readers (HRX response bodies are tolerated in a few shapes) ---------- */

export function str(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.map(str).filter(Boolean).join(", ");
  const o = obj(v);
  if (o) return str(o.name ?? o.name_en ?? o.title ?? o.label ?? o.en ?? "");
  return "";
}

function first(o: Json | undefined, ...keys: string[]): unknown {
  if (!o) return undefined;
  for (const k of keys) {
    const v = k.split(".").reduce<unknown>((acc, part) => obj(acc)?.[part], o);
    if (v != null && v !== "") return v;
  }
  return undefined;
}

const codeOf = (o: Json | undefined) =>
  str(first(o, "employee_code", "employeeCode", "code", "employee.employee_code")).toUpperCase();

export function rowsOf(body: Json): Json[] {
  for (const v of [body.data, body.users, body.employees, body.items, obj(body.data)?.data]) {
    if (Array.isArray(v)) return v as Json[];
  }
  return [];
}

export function nextUrlOf(body: Json): string | null {
  const meta = obj(body.meta) ?? {};
  const pag = obj(body.pagination) ?? {};
  const links = obj(body.links) ?? {};
  const next = pag.next_page_url ?? body.next_page_url ?? links.next ?? meta.next_page_url ?? pag.next;
  return typeof next === "string" && next ? next : null;
}

export function hasMorePages(body: Json, page: number, got: number, perPage = PER_PAGE): boolean {
  const meta = obj(body.meta) ?? obj(body.pagination) ?? {};
  const last = Number(meta.last_page ?? meta.total_pages ?? NaN);
  if (Number.isFinite(last)) return page < last;
  if (typeof meta.has_more_pages === "boolean") return meta.has_more_pages;
  return got >= perPage;
}

/* ---------- Authorization block → ERC role + permissions ---------- */

export interface HrxAuthorization {
  role: UserRole;
  roleName: string | null;
  permissions: Permission[];
  managerCode: string | null;
}

export interface HrxIdentity {
  employeeCode: string;
  name: string;
  email: string;
}

/** Role HRX names, or (if HRX uses its own role keys) the closest ERC role for those permissions. */
function roleFrom(key: string, permissions: Permission[]): UserRole {
  const k = key.toUpperCase();
  if ((ROLES as string[]).includes(k)) return k as UserRole;
  if (permissions.includes("erc.users.manage")) return "ADMIN";
  if (permissions.includes("erc.meetings.create")) return "ER";
  if (permissions.includes("erc.analytics.view") || permissions.includes("erc.history.view")) return "HR";
  return "MANAGER";
}

export function parseAuthorization(source: Json | undefined): HrxAuthorization | null {
  const a = obj(source?.authorization) ?? source;
  if (!a) return null;
  const raw = first(a, "permissions", "effective_permissions");
  if (!Array.isArray(raw)) return null; // HRX always sends the list, even []
  const permissions = raw.map((p) => (typeof p === "string" ? p : str(obj(p)?.key))).filter(isPermission);
  const roleObj = obj(a.role);
  const key = str(first(a, "role_key", "roleKey", "role.key") ?? (typeof a.role === "string" ? a.role : ""));
  const scope = obj(a.scope);
  return {
    role: roleFrom(key, permissions),
    roleName: str(first(a, "role_name", "roleName") ?? roleObj?.name) || null,
    permissions,
    managerCode: (str(first(a, "manager_code", "managerCode") ?? scope?.manager_code).toUpperCase() || null),
  };
}

export function parseIdentity(source: Json | undefined, fallbackUsername = ""): HrxIdentity | null {
  const e = obj(first(source, "employee", "user", "authorization.employee")) ?? source;
  const employeeCode = codeOf(e);
  const name = str(first(e, "name", "full_name", "name_en", "display_name"));
  let email = str(first(e, "email", "work_email")).toLowerCase();
  if (!email && fallbackUsername.includes("@")) email = fallbackUsername.toLowerCase();
  if (!employeeCode) return null;
  // ERC accounts need a unique email; HRX is matched by employee code, so a placeholder is safe.
  if (!email) email = `${employeeCode.toLowerCase()}@hrx.invalid`;
  return { employeeCode, name: name || employeeCode, email };
}

/* ---------- Employee sign-in ---------- */

export interface HrxSession {
  token: string;
  identity: HrxIdentity;
  authorization: HrxAuthorization;
}

/** Checks an employee's HRX username (work email or code) and password for ERC. */
export async function hrxLogin(username: string, password: string): Promise<HrxSession> {
  const body = await call("/api/v1/erc/login", { method: "POST", body: { username, password } });
  const data = obj(body.data) ?? body;
  const token = str(data.access_token ?? data.token);
  const identity = parseIdentity(data, username);
  const authorization = parseAuthorization(data);
  if (!token || !identity || !authorization) {
    logShape("POST /api/v1/erc/login", data);
    throw new HrxError("bad_response");
  }
  return { token, identity, authorization };
}

/** Live role and permissions for an ERC token (also validates a token HRX hands over at launch). */
export async function hrxPermissions(token: string): Promise<{ identity: HrxIdentity | null; authorization: HrxAuthorization }> {
  const body = await call("/api/v1/erc/permissions", { bearer: token });
  const data = obj(body.data) ?? body;
  const authorization = parseAuthorization(data);
  if (!authorization) {
    logShape("GET /api/v1/erc/permissions", data);
    throw new HrxError("bad_response");
  }
  return { identity: parseIdentity(data), authorization };
}

export async function hrxLogout(token: string): Promise<void> {
  try {
    await call("/api/v1/erc/logout", { method: "POST", bearer: token });
  } catch {
    /* already revoked or HRX unreachable: the ERC session ends either way */
  }
}

/* ---------- Employees the signed-in person may see (directory) ---------- */

/** One call, always `?page=1&per_page=500`: HRX returns everyone this person may see. */
export async function fetchErcEmployees(token: string): Promise<Json[]> {
  return rowsOf(await call("/api/v1/erc/employees?page=1&per_page=500", { bearer: token }));
}

/**
 * HRX rows → ERC directory rows. HRX sends: employee_code, name, department, direct_manager,
 * units, joining_date (plus job title / team / status if present). A field HRX does not send
 * keeps the value ERC already has (`existing`), or "—" for a new employee.
 */
export function toDirectory(
  raw: Json[],
  existing: Map<string, DirectoryRow> = new Map(),
): { managers: ManagerRecord[]; employees: DirectoryRow[] } {
  const managers = new Map<string, ManagerRecord>();
  const employees: DirectoryRow[] = [];
  for (const e of raw) {
    const code = codeOf(e);
    const name = str(first(e, "name", "full_name", "name_en", "display_name"));
    if (!code || !name) continue;
    const before = existing.get(code);
    const keep = (v: string, field: keyof DirectoryRow) => v || (before?.[field] as string | undefined) || "—";

    const mgr = obj(first(e, "direct_manager", "manager", "line_manager"));
    const mgrCode = (codeOf(mgr) || str(first(e, "manager_code", "direct_manager_code"))).toUpperCase();
    let managerCode = before?.managerCode ?? UNASSIGNED.code;
    if (mgrCode) {
      managerCode = mgrCode;
      const prev = managers.get(mgrCode);
      managers.set(mgrCode, {
        code: mgrCode,
        name: str(first(mgr, "name", "full_name")) || prev?.name || mgrCode,
        title: str(first(mgr, "job_title", "title", "position")) || prev?.title || "—",
      });
    } else if (managerCode === UNASSIGNED.code) {
      managers.set(UNASSIGNED.code, UNASSIGNED);
    }

    const status = str(first(e, "employment_status", "status")).toLowerCase();
    employees.push({
      code,
      name,
      title: keep(str(first(e, "job_title", "jobTitle", "title", "position", "designation")), "title"),
      department: keep(str(first(e, "department", "department_name")), "department"),
      unit: keep(str(first(e, "units", "unit", "unit_name", "project")), "unit"),
      team: keep(str(first(e, "team", "team_name", "teams")), "team"),
      managerCode,
      status: status === "" || status === "active" ? "Active" : "Inactive",
    });
  }
  // A manager who is also an employee keeps their own name/title from their employee row.
  for (const emp of employees) {
    if (managers.has(emp.code)) managers.set(emp.code, { code: emp.code, name: emp.name, title: emp.title });
  }
  return { managers: [...managers.values()], employees };
}

/* ---------- Assigned ERC users (machine to machine) ---------- */

export interface HrxUserRow {
  identity: HrxIdentity;
  authorization: HrxAuthorization;
  active: boolean;
}

export async function fetchErcUsers(updatedSince?: string): Promise<{ users: HrxUserRow[]; cursor: string | null }> {
  const users: HrxUserRow[] = [];
  let cursor: string | null = null;
  let url: string | null = null;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({ page: String(page), per_page: String(PER_PAGE) });
    if (updatedSince) params.set("updated_since", updatedSince);
    const body = await call(url ?? `/api/v1/integrations/erc-users?${params}`);
    if (page === 1) {
      const g = obj(body.meta)?.generated_at ?? body.generated_at;
      cursor = typeof g === "string" && g ? g : null;
    }
    const got = rowsOf(body);
    for (const row of got) {
      const identity = parseIdentity(row);
      const authorization = parseAuthorization(row) ?? { role: "MANAGER" as UserRole, roleName: null, permissions: [], managerCode: null };
      if (!identity) continue;
      // active:false means REVOKE. A missing flag with no permissions is treated the same.
      const active = row.active === true || (row.active == null && authorization.permissions.length > 0);
      users.push({ identity, authorization, active: active && authorization.permissions.length > 0 });
    }
    url = nextUrlOf(body);
    if (!url && !hasMorePages(body, page, got.length)) break;
    if (!got.length) break;
  }
  return { users, cursor };
}

/* ---------- Sync state (table from 003_hrx_sync.sql) ---------- */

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
    /* table not created yet: sync still works */
  }
}
