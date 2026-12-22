/**
 * Violations referred to ERC from MRP. The records live in HRX (type `viol` requests); ERC reads them
 * and sends the ERC update. Status keys and option keys are HRX's, the same ones MRP uses, so MRP keeps
 * reading the outcome unchanged. Labels follow MRP's wording.
 */

export const ERC_STATUSES = ["received", "inv", "noaction", "warning", "penalty"] as const;
export type ErcStatus = (typeof ERC_STATUSES)[number];
export const isErcStatus = (v: unknown): v is ErcStatus => ERC_STATUSES.includes(v as ErcStatus);

/** Statuses ERC can still change; after a final decision HRX locks the case. */
export const OPEN_ERC_STATUSES: ErcStatus[] = ["received", "inv"];

type L2 = [en: string, ar: string];
type Tone = "ok" | "warn" | "risk" | "info" | "mute" | "ai";

export const ERC_STATUS_META: Record<ErcStatus, { label: L2; tone: Tone }> = {
  received: { label: ["Received by ERC", "استلمها ERC"], tone: "ai" },
  inv: { label: ["Under investigation", "قيد التحقيق"], tone: "warn" },
  noaction: { label: ["Closed, no action", "أُغلقت دون إجراء"], tone: "mute" },
  warning: { label: ["Written warning", "إنذار كتابي"], tone: "info" },
  penalty: { label: ["Financial penalty", "جزاء مالي"], tone: "risk" },
};

export const CATEGORY_LABEL: Record<string, L2> = {
  exec: ["Executive", "تنفيذية"],
  behav: ["Behavioral", "سلوكية"],
};

export const SUB_LABEL: Record<string, L2> = {
  task_incorrect: ["Task done incorrectly", "خطأ في تنفيذ مهمة"],
  ignored_procedures: ["Ignored instructions or procedures", "مخالفة تعليمات أو إجراءات العمل"],
  refused_assignment: ["Refused or objected to an assignment", "رفض أو اعتراض على تكليف"],
  late_delivery: ["Late delivery without reason", "تأخير تسليم دون مبرر"],
  negligence: ["Negligence affecting quality", "إهمال يؤثر على جودة العمل"],
  late_absent_shift: ["Late or absent from shift", "تأخير أو غياب عن الوردية"],
  argument: ["Argument or fight between colleagues", "مشادة أو شجار بين زملاء"],
  verbal_abuse: ["Verbal abuse", "تعدٍّ لفظي"],
  physical_aggression: ["Physical aggression", "تعدٍّ جسدي"],
  inappropriate_conduct: ["Inappropriate conduct", "سلوك غير لائق مع زميل أو مدير"],
  harassment: ["Harassment or abuse", "إساءة أو تحرش"],
  resource_misuse: ["Misuse of company resources", "إساءة استخدام موارد الشركة"],
  other: ["Other", "أخرى"],
};

export const PARTY_ROLE_LABEL: Record<string, L2> = {
  involved: ["Involved party", "طرف مشارك"],
  witness: ["Witness", "شاهد"],
  affected: ["Affected person", "متضرر"],
};

export const IMPACT_LABEL: Record<string, L2> = {
  financial_loss: ["Financial loss or cost", "خسارة أو تكلفة مالية"],
  reputation: ["Reputational impact", "تأثير على سمعة الشركة"],
  late_client_delivery: ["Late delivery to a client", "تأخير تسليم للعميل"],
  client_content_error: ["Error in content delivered to a client", "خطأ في محتوى سُلّم للعميل"],
  client_loss_risk: ["Risk of losing a client or contract", "خطر فقد عميل أو عقد"],
};

export const SUGGESTED_LABEL: Record<string, L2> = {
  written_warning: ["Written warning", "إنذار كتابي"],
  financial_deduction: ["Financial deduction", "خصم مالي"],
  investigation: ["Open an investigation", "فتح تحقيق"],
  transfer: ["Transfer / administrative action", "نقل / إجراء إداري"],
  other: ["Other", "أخرى"],
};

export const SCOPE_LABEL: Record<string, L2> = {
  internal: ["Internal only", "داخلي فقط"],
  client: ["Reached a client", "وصل إلى العميل"],
  external: ["Other external harm", "ضرر خارجي آخر"],
};

export const SEVERITY_LABEL: Record<string, L2> = {
  low: ["Low", "منخفضة"],
  mid: ["Medium", "متوسطة"],
  high: ["High", "عالية"],
};

export const YES_NO_LABEL: Record<string, L2> = { yes: ["Yes", "نعم"], no: ["No", "لا"] };

/** Request statuses of a direct deduction (type `ded`), which never goes through ERC. */
export const DEDUCTION_STATUS_META: Record<string, { label: L2; tone: Tone }> = {
  pgm: { label: ["Pending GM", "بانتظار المدير العام"], tone: "warn" },
  phr: { label: ["Pending HR", "بانتظار HR"], tone: "info" },
  ret: { label: ["Returned", "معاد للتعديل"], tone: "warn" },
  app: { label: ["Approved", "معتمد"], tone: "ok" },
  rej: { label: ["Rejected", "مرفوض"], tone: "risk" },
  can: { label: ["Cancelled", "ملغي"], tone: "mute" },
};

/** A label from one of the lists above; an unknown key shows as it is. */
export function labelOf(list: Record<string, L2>, key: string, lang: "en" | "ar"): string {
  const l = list[key];
  return l ? l[lang === "ar" ? 1 : 0] : key;
}

export const statusLabel = (s: ErcStatus, lang: "en" | "ar") => ERC_STATUS_META[s].label[lang === "ar" ? 1 : 0];

/** A name sent in both languages. */
export type Named = { en: string; ar: string };
export const nameIn = (n: Named, lang: "en" | "ar") => (lang === "ar" ? n.ar || n.en : n.en || n.ar);

/** One case in the ERC inbox (list row). */
export interface ViolationCase {
  code: string;
  ref: string;
  ercStatus: ErcStatus;
  ercNote: string;
  employeeCode: string;
  employee: Named;
  jobTitle: string;
  department: Named;
  unit: Named;
  createdBy: Named;
  category: string;
  sub: string;
  subOther: string;
  date: string;
  scope: string;
  severity: string;
  description: string;
  suggested: string;
  penalty: string;
  attachmentsCount: number;
  canUpdate: boolean;
  submittedAt: string;
  updatedAt: string;
}

export interface ViolationParty {
  code: string;
  name: Named;
  role: string;
}

export interface ViolationHistoryEntry {
  at: string;
  actor: Named;
  label: Named;
  ercStatus: ErcStatus | null;
  note: string;
}

export interface ViolationFile {
  id: string;
  name: string;
  size: number;
}

/** One row of the employee's last 6 months: a violation (`viol`) or a direct deduction (`ded`). */
export interface EarlierCase extends ViolationCase {
  type: string;
  /** Request status; for a deduction this is the one to show, since it has no ERC status. */
  requestStatus: string;
  /** Deduction, % of basic salary. */
  pct: string;
}

/** One case with the head of department's full report, history, files and earlier violations. */
export interface ViolationDetail extends ViolationCase {
  time: string;
  place: string;
  parties: ViolationParty[];
  client: string;
  clientComplaint: string;
  impacts: string[];
  immediate: string;
  confronted: string;
  employeeResponse: string;
  history: ViolationHistoryEntry[];
  files: ViolationFile[];
  /** The employee's other violations and direct deductions in the last 6 months. */
  earlier: EarlierCase[];
}
