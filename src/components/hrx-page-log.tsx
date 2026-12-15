import { HrxConsole } from "@/components/hrx-console";
import { hrxPageLog } from "@/lib/hrx-log";

/**
 * Sends the HRX calls made for this request to the browser console (only with HRX_DEBUG=1).
 * Place it last in a page: it renders after the page's data has loaded.
 */
export function HrxPageLog() {
  const entries = hrxPageLog();
  return entries.length ? <HrxConsole entries={entries} /> : null;
}
