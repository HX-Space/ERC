/**
 * Server log of every HRX call ERC makes (visible in the Vercel logs; nothing is sent to the browser).
 *
 *  - Always: one line per call with method, path, status and time.
 *  - With HRX_DEBUG=1: the request and response JSON follow.
 *
 * Passwords, tokens and secrets are replaced with "[removed]"; the Authorization header is never logged.
 */

export interface HrxCall {
  method: string;
  url: string;
  status: number | null; // null: HRX did not answer
  ms: number;
  request?: unknown;
  response?: unknown;
}

const hrxDebug = () => process.env.HRX_DEBUG === "1";

const SECRET_KEY = /pass(word)?|secret|token|authori[sz]ation|api[_-]?key|signature/i;

/** Copies a JSON value with secret fields replaced. */
function redact(value: unknown, depth = 0): unknown {
  if (depth > 12 || value == null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) => [
      k,
      SECRET_KEY.test(k) ? "[removed]" : redact(v, depth + 1),
    ]),
  );
}

const clip = (text: string, max = 8000) =>
  text.length > max ? `${text.slice(0, max)}… [${text.length - max} more characters]` : text;

export function recordHrxCall(call: HrxCall) {
  const line = `[hrx] ${call.method} ${call.url} -> ${call.status ?? "no response"} (${call.ms} ms)`;
  if (call.status == null || call.status >= 400) console.warn(line);
  else console.info(line);
  if (!hrxDebug()) return;
  if (call.request !== undefined) console.info(`[hrx]   request: ${clip(JSON.stringify(redact(call.request)))}`);
  if (call.response !== undefined) console.info(`[hrx]   response: ${clip(JSON.stringify(redact(call.response)))}`);
}
