import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";

/**
 * A record of every HRX call ERC's server makes, so the calls can be checked even though the
 * browser never talks to HRX itself.
 *
 *  - Vercel logs: always one line per call (method, path, status, time). With HRX_DEBUG=1 the
 *    request and response bodies follow.
 *  - Browser console: with HRX_DEBUG=1, the calls made for a page or a save are printed there.
 *
 * Passwords, tokens and secrets are replaced with "[removed]" everywhere; the Authorization
 * header is never recorded.
 */

export interface HrxLogEntry {
  id: string;
  method: string;
  url: string;
  status: number | null; // null: HRX did not answer
  ms: number;
  request?: unknown;
  response?: unknown;
}

export const hrxDebug = () => process.env.HRX_DEBUG === "1";

const SECRET_KEY =
  /pass(word)?|secret|token|authori[sz]ation|api[_-]?key|signature/i;

/** Copies a JSON value with secret fields replaced. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 12 || value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) => [
      k,
      SECRET_KEY.test(k) ? "[removed]" : redact(v, depth + 1),
    ]),
  );
}

/** Calls made inside a save (server action) are collected here... */
const actionStore = new AsyncLocalStorage<HrxLogEntry[]>();
/** ...and calls made while rendering a page here, one list per request. */
const renderStore = cache((): HrxLogEntry[] => []);

function currentStore(): HrxLogEntry[] | undefined {
  const inAction = actionStore.getStore();
  if (inAction) return inAction;
  try {
    return renderStore();
  } catch {
    return undefined; // outside a request
  }
}

const clip = (text: string, max = 8000) =>
  text.length > max
    ? `${text.slice(0, max)}… [${text.length - max} more characters]`
    : text;

export function recordHrxCall(entry: Omit<HrxLogEntry, "id">) {
  const safe: HrxLogEntry = {
    ...entry,
    id: crypto.randomUUID(),
    request: entry.request === undefined ? undefined : redact(entry.request),
    response: entry.response === undefined ? undefined : redact(entry.response),
  };
  const line = `[hrx] ${safe.method} ${safe.url} -> ${safe.status ?? "no response"} (${safe.ms} ms)`;
  if (safe.status == null || safe.status >= 400) console.warn(line);
  else console.info(line);
  if (!hrxDebug()) return;
  if (safe.request !== undefined)
    console.info(`[hrx]   request: ${clip(JSON.stringify(safe.request))}`);
  if (safe.response !== undefined)
    console.info(`[hrx]   response: ${clip(JSON.stringify(safe.response))}`);
  currentStore()?.push(safe);
}

/** The HRX calls this page request has made so far, for the browser console (empty unless HRX_DEBUG=1). */
export function hrxPageLog(): HrxLogEntry[] {
  return hrxDebug() ? [...(currentStore() ?? [])] : [];
}

/** Runs a save and attaches the HRX calls it made, for the browser console (only with HRX_DEBUG=1). */
export async function withHrxLog<T extends object>(
  run: () => Promise<T>,
): Promise<T & { hrxLog?: HrxLogEntry[] }> {
  if (!hrxDebug()) return run();
  const entries: HrxLogEntry[] = [];
  const result = await actionStore.run(entries, run);
  return { ...result, hrxLog: entries };
}
