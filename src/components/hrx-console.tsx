"use client";

import { useEffect } from "react";
import type { HrxLogEntry } from "@/lib/hrx-log";

// The layout and the page both send what they saw; print each call once.
const printed = new Set<string>();

/** Prints HRX calls in the browser console, one collapsible group per call. */
export function printHrxLog(entries: HrxLogEntry[] | undefined) {
  for (const e of entries ?? []) {
    if (printed.has(e.id)) continue;
    printed.add(e.id);
    const failed = e.status == null || e.status >= 400;
    console.groupCollapsed(
      `%cHRX%c ${e.method} ${e.url} %c${e.status ?? "no response"}%c (${e.ms} ms)`,
      "background:#2563eb;color:#fff;padding:1px 5px;border-radius:3px",
      "",
      `font-weight:600;color:${failed ? "#dc2626" : "#16a34a"}`,
      "color:#888",
    );
    if (e.request !== undefined) console.log("Request body", e.request);
    console.log("Response", e.response);
    console.groupEnd();
  }
}

export function HrxConsole({ entries }: { entries: HrxLogEntry[] }) {
  useEffect(() => printHrxLog(entries), [entries]);
  return null;
}
