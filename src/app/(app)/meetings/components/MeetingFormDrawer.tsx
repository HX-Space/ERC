"use client";

import { useId, useMemo, useState } from "react";
import { Monitor, Phone, Search, X } from "lucide-react";
import { assistMeetingAction } from "@/app/actions/ai";
import { createMeetingAction } from "@/app/actions/meetings";
import { Button } from "@/components/ui/button";
import { useLang, useT } from "@/components/i18n/lang";
import { Drawer } from "@/components/ui/drawer";
import { channelLabel } from "@/components/ui/meeting-channel";
import { Pill } from "@/components/ui/pill";
import { RichTextEditor } from "@/components/ui/rich-text";
import { AttachmentPicker } from "@/components/ui/attachments";
import { discardUploadAction } from "@/app/actions/attachments";
import type { PendingAttachment } from "@/lib/attachments";
import { useToast } from "@/components/ui/toast";
import type { MeetingAiAssist } from "@/lib/ai";
import { MEETING_NEEDS_CONTENT, OUTCOME_SECTIONS, PULSE_INDICATORS, PULSE_SCALE, PULSE_SCALE_AR } from "@/lib/constants";
import { htmlToText } from "@/lib/rich-text";
import { addDaysIso, todayIso } from "@/lib/format";
import { avgPulse, emptyPulse, formatPulse, hasPulseScore } from "@/lib/pulse";
import type {
  EmployeeRecord,
  MeetingChannel,
  MeetingType,
  PulseScores,
} from "@/types";

const CHANNEL_OPTIONS: MeetingChannel[] = ["Face-to-Face", "Online", "Phone"];

type FormState = {
  meetingType: MeetingType;
  channel: MeetingChannel;
  meetingDate: string;
  employeeCodes: string[];
  positive: string;
  risk: string;
  negative: string;
  recommendation: string;
  followUpNote: string;
  pulse: PulseScores;
  pulseNote: string;
  followups: Array<{ item: string; targetDate: string }>;
  aiSummary: string;
  aiAccepted: boolean;
  attachments: PendingAttachment[];
};

function blank(): FormState {
  return {
    meetingType: "Individual",
    channel: "Face-to-Face",
    meetingDate: todayIso(),
    employeeCodes: [],
    positive: "",
    risk: "",
    negative: "",
    recommendation: "",
    followUpNote: "",
    pulse: emptyPulse(),
    pulseNote: "",
    followups: [],
    aiSummary: "",
    aiAccepted: false,
    attachments: [],
  };
}

export function MeetingFormDrawer({
  open,
  employees,
  onClose,
  attachmentsOn = false,
}: {
  open: boolean;
  employees: EmployeeRecord[];
  onClose: () => void;
  attachmentsOn?: boolean;
}) {
  const { toast } = useToast();
  const t = useT();
  const [form, setForm] = useState<FormState>(blank);
  const [ai, setAi] = useState<
    (MeetingAiAssist & { source: "openai" | "local"; model: string; notice?: string }) | null
  >(null);
  const [analysing, setAnalysing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Department, unit and team come from the chosen employee(s); they are not picked by hand.
  const chosen = useMemo(
    () =>
      form.employeeCodes
        .map((code) => employees.find((e) => e.code === code))
        .filter((e): e is EmployeeRecord => !!e),
    [employees, form.employeeCodes],
  );
  const org = useMemo(() => {
    const join = (values: string[]) => [...new Set(values.filter((v) => v && v !== "—"))].join(", ");
    return {
      department: join(chosen.map((e) => e.department)),
      unit: join(chosen.map((e) => e.unit)),
      team: join(chosen.map((e) => e.team)),
    };
  }, [chosen]);

  const pool = employees.filter((e) => e.status === "Active" && !form.employeeCodes.includes(e.code));

  const canAdd = form.meetingType === "Group" || form.employeeCodes.length === 0;

  function close(saved = false) {
    // Cancelled: remove files that were uploaded for this unsaved meeting.
    if (!saved) form.attachments.forEach((a) => void discardUploadAction(a.publicId, a.resourceType));
    setForm(blank());
    setAi(null);
    onClose();
  }

  async function save() {
    // Outcomes and pulse are optional, but a meeting with neither needs at least one attachment.
    const hasOutcome = [form.positive, form.risk, form.negative, form.recommendation, form.followUpNote].some(
      (v) => htmlToText(v).trim(),
    );
    const hasPulse = form.meetingType === "Individual" && hasPulseScore(form.pulse);
    if (!hasOutcome && !hasPulse && !form.attachments.length) {
      toast(t(MEETING_NEEDS_CONTENT.en, MEETING_NEEDS_CONTENT.ar));
      return;
    }
    setSaving(true);
    const pulse =
      form.meetingType === "Individual" &&
      Object.values(form.pulse).some((v) => v !== null)
        ? form.pulse
        : null;

    const result = await createMeetingAction({
      meetingDate: form.meetingDate,
      meetingType: form.meetingType,
      channel: form.channel,
      department: org.department,
      unit: org.unit,
      team: org.team,
      employeeCodes: form.employeeCodes,
      positive: form.positive,
      risk: form.risk,
      negative: form.negative,
      recommendation: form.recommendation,
      followUpNote: form.followUpNote,
      pulse,
      pulseNote: form.pulseNote,
      aiSummary: form.aiAccepted ? form.aiSummary : "",
      followups: form.followups,
      attachments: form.attachments,
    });
    setSaving(false);

    if (!result.ok) {
      toast(result.error);
      return;
    }

    toast(t(`${result.id} saved to meeting history.`, `تم حفظ ${result.id} في سجل الاجتماعات.`));
    close(true);
  }

  return (
    <Drawer
      open={open}
      title={t("New meeting record", "سجل اجتماع جديد")}
      onClose={() => close()}
      width={1040}
      footer={
        <>
          <Button aria-label={t("Cancel new meeting", "إلغاء سجل الاجتماع الجديد")} onClick={() => close()}>
            {t("Cancel", "إلغاء")}
          </Button>
          <Button
            variant="primary"
            aria-label={t("Save meeting", "حفظ الاجتماع")}
            disabled={saving}
            onClick={save}
          >
            {saving ? t("Saving…", "جارٍ الحفظ…") : t("Save meeting", "حفظ الاجتماع")}
          </Button>
        </>
      }
    >
      <section className="space-y-3 rounded-[var(--radius)] border border-line bg-surface p-4">
        <h3 className="text-sm">{t("Meeting information", "معلومات الاجتماع")}</h3>
        <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted">
              {form.meetingType === "Group" ? t("Employees", "الموظفون") : t("Employee", "الموظف")}
            </span>
            <EmployeePicker
              chosen={chosen}
              pool={pool}
              canAdd={canAdd}
              onAdd={(code) => setForm((f) => ({ ...f, employeeCodes: [...f.employeeCodes, code] }))}
              onRemove={(code) =>
                setForm((f) => ({ ...f, employeeCodes: f.employeeCodes.filter((c) => c !== code) }))
              }
            />
            {!canAdd ? (
              <p className="text-xs text-faint">
                {t("Switch to Group to add more participants.", "انتقل إلى «جماعي» لإضافة مشاركين آخرين.")}
              </p>
            ) : null}
          </div>
          <Field label={t("Meeting date", "تاريخ الاجتماع")}>
            <input
              type="date"
              max={todayIso()}
              value={form.meetingDate}
              onChange={(e) => setForm((f) => ({ ...f, meetingDate: e.target.value }))}
              className="w-full rounded-lg border border-line-2 bg-surface px-3 py-2 outline-none"
            />
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <ReadOnlyField label={t("Department", "القسم")} value={org.department} />
          <ReadOnlyField label={t("Unit", "الوحدة")} value={org.unit} />
          <ReadOnlyField label={t("Team", "الفريق")} value={org.team} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={t("Meeting type", "نوع الاجتماع")}>
            <Seg
              options={["Individual", "Group"]}
              labels={{ Individual: t("Individual", "فردي"), Group: t("Group", "جماعي") }}
              value={form.meetingType}
              onChange={(v) =>
                setForm((f) => ({
                  ...f,
                  meetingType: v as MeetingType,
                  employeeCodes: v === "Individual" ? f.employeeCodes.slice(0, 1) : f.employeeCodes,
                }))
              }
            />
          </Field>
          <Field label={t("Channel", "القناة")}>
            <ChannelSeg value={form.channel} onChange={(v) => setForm((f) => ({ ...f, channel: v }))} />
          </Field>
        </div>
      </section>

      <section className="space-y-3 rounded-[var(--radius)] border border-line bg-surface p-4">
        <h3 className="text-sm">{t("Meeting outcomes", "مخرجات الاجتماع")}</h3>
        {OUTCOME_SECTIONS.map((sec) => (
          <div key={sec.key} className="grid grid-cols-[4px_minmax(0,1fr)] gap-3">
            <i
              className={
                sec.tone === "pos"
                  ? "rounded bg-ok"
                  : sec.tone === "risk"
                    ? "rounded bg-warn"
                    : sec.tone === "neg"
                      ? "rounded bg-risk"
                      : sec.tone === "rec"
                        ? "rounded bg-info"
                        : "rounded bg-line-2"
              }
            />
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-xs font-semibold text-muted">{`${t(sec.label, sec.labelAr)} · ${t(sec.hint, sec.hintAr)}`}</span>
              <RichTextEditor
                label={t(sec.label, sec.labelAr)}
                value={form[sec.key]}
                onChange={(html) => setForm((f) => ({ ...f, [sec.key]: html }))}
                minHeight={240}
              />
            </div>
          </div>
        ))}
        <Button
          variant="ai"
          aria-label={t("Analyse notes with AI", "تحليل الملاحظات بالذكاء الاصطناعي")}
          disabled={analysing}
          onClick={async () => {
            setAnalysing(true);
            const result = await assistMeetingAction({
              positive: form.positive,
              risk: form.risk,
              negative: form.negative,
              recommendation: form.recommendation,
              followUpNote: form.followUpNote,
              meetingDate: form.meetingDate,
            });
            setAnalysing(false);
            if (!result.ok) {
              toast(result.error);
              return;
            }
            setAi(result);
            setForm((f) => ({ ...f, aiSummary: result.summary, aiAccepted: false }));
          }}
        >
          {analysing ? t("Analysing…", "جارٍ التحليل…") : t("Analyse notes with AI", "تحليل الملاحظات بالذكاء الاصطناعي")}
        </Button>
        {ai ? (
          <div className="space-y-2 rounded-[var(--radius)] border border-ai bg-ai-soft p-3">
            <div className="flex flex-wrap items-center gap-2 font-semibold text-ai">
              {t("AI suggestions", "اقتراحات الذكاء الاصطناعي")}{" "}
              <Pill tone="ai">{ai.source === "openai" ? ai.model : t("Local engine", "المحرك المحلي")}</Pill>
            </div>
            {ai.notice ? <p className="text-[12px] text-muted">{ai.notice}</p> : null}
            {ai.summary ? (
              <div className="rounded-lg bg-surface p-3 text-sm">
                <small className="text-[12px] font-medium text-muted">
                  {t("Meeting summary", "ملخص الاجتماع")}
                </small>
                <p className="mt-1" dir="auto">{ai.summary}</p>
                <div className="mt-2 flex gap-2">
                  <Button
                    size="sm"
                    aria-label={t("Accept AI summary", "قبول ملخص الذكاء الاصطناعي")}
                    aria-pressed={form.aiAccepted}
                    onClick={() => {
                      setForm((f) => ({ ...f, aiAccepted: true }));
                      toast(t("Summary will be saved with the meeting.", "سيُحفظ الملخص مع الاجتماع."));
                    }}
                  >
                    {form.aiAccepted ? t("Accepted", "مقبول") : t("Accept", "قبول")}
                  </Button>
                </div>
              </div>
            ) : null}
            {ai.fus.map((fu, i) => (
              <div key={i} className="flex items-start justify-between gap-2 rounded-lg bg-surface p-3 text-sm">
                <div>
                  <small className="text-[12px] font-medium text-muted">
                    {t("Suggested follow-up", "متابعة مقترحة")}
                  </small>
                  <p className="mt-1">{fu.item}</p>
                </div>
                <Button
                  size="sm"
                  aria-label={t("Add suggested follow-up", "إضافة المتابعة المقترحة")}
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      followups: [...f.followups, { item: fu.item, targetDate: fu.target }],
                    }))
                  }
                >
                  {t("Add follow-up", "إضافة متابعة")}
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {form.meetingType === "Individual" ? (
        <section className="space-y-3 rounded-[var(--radius)] border border-line bg-surface p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm">{t("Employee Pulse Review", "مراجعة النبض للموظف")}</h3>
              <p className="text-xs text-faint">
                {t("Development observation, not a performance appraisal.", "ملاحظة تطويرية، وليست تقييم أداء.")}
              </p>
            </div>
            <div className="text-end">
              <div className="text-xs text-muted">{t("Meeting pulse", "نبض الاجتماع")}</div>
              <b className="font-[family-name:var(--font-display)] text-2xl">
                {formatPulse(avgPulse(form.pulse))}
              </b>
            </div>
          </div>
          {PULSE_INDICATORS.map((ind) => (
            <div
              key={ind.key}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2 last:border-0"
            >
              <div>
                <b className="text-sm">{t(ind.label, ind.labelAr)}</b>
                <small className="block text-[11.5px] text-faint">{t(ind.hint, ind.hintAr)}</small>
              </div>
              <div className="flex gap-1" role="group" aria-label={t(ind.label, ind.labelAr)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    title={t(PULSE_SCALE[n], PULSE_SCALE_AR[n])}
                    aria-label={`${t(ind.label, ind.labelAr)} ${n}`}
                    aria-pressed={form.pulse[ind.key] === n}
                    className={`grid size-8 cursor-pointer place-items-center rounded-md border outline-none mono text-xs ${
                      form.pulse[ind.key] === n
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line-2 text-muted hover:border-accent"
                    }`}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        pulse: {
                          ...f.pulse,
                          [ind.key]: f.pulse[ind.key] === n ? null : n,
                        },
                      }))
                    }
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={t(`${ind.label} not observed`, `${ind.labelAr} لم تتم الملاحظة`)}
                  aria-pressed={form.pulse[ind.key] === "NO"}
                  className={`cursor-pointer rounded-md border px-2 outline-none mono text-[11px] ${
                    form.pulse[ind.key] === "NO"
                      ? "border-line-2 bg-surface-2"
                      : "border-line-2 text-muted"
                  }`}
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      pulse: {
                        ...f.pulse,
                        [ind.key]: f.pulse[ind.key] === "NO" ? null : "NO",
                      },
                    }))
                  }
                >
                  {t("N/O", "غ/م")}
                </button>
              </div>
            </div>
          ))}
          <Field label={t("Reviewer notes (optional)", "ملاحظات المراجع (اختياري)")}>
            <textarea
              rows={4}
              dir="auto"
              value={form.pulseNote}
              onChange={(e) => setForm((f) => ({ ...f, pulseNote: e.target.value }))}
              className="w-full rounded-lg border border-line-2 bg-surface px-3 py-2 outline-none"
            />
          </Field>
        </section>
      ) : (
        <section className="rounded-[var(--radius)] border border-line bg-surface p-4 text-sm text-muted">
          {t("Pulse ratings are recorded for individual meetings only.", "تُسجَّل تقييمات النبض للاجتماعات الفردية فقط.")}
        </section>
      )}

      {attachmentsOn ? (
        <section className="space-y-3 rounded-[var(--radius)] border border-line bg-surface p-4">
          <div>
            <h3 className="text-sm">{t("Attachments", "المرفقات")}</h3>
            <p className="text-xs text-muted">
              {t("Required if no outcome or pulse is entered.", "مطلوب إذا لم تُكتب أي نتيجة أو تقييم نبض.")}
            </p>
          </div>
          <AttachmentPicker
            owner="meeting"
            value={form.attachments}
            onChange={(attachments) => setForm((f) => ({ ...f, attachments }))}
          />
        </section>
      ) : null}

      <section className="space-y-3 rounded-[var(--radius)] border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm">{t("Follow-ups from this meeting", "المتابعات من هذا الاجتماع")}</h3>
          <Button
            size="sm"
            aria-label={t("Add follow-up", "إضافة متابعة")}
            onClick={() =>
              setForm((f) => ({
                ...f,
                followups: [
                  ...f.followups,
                  { item: "", targetDate: addDaysIso(todayIso(), 14) },
                ],
              }))
            }
          >
            {t("+ Add follow-up", "+ إضافة متابعة")}
          </Button>
        </div>
        {form.followups.length ? (
          form.followups.map((fu, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-[1fr_160px_auto] md:items-end">
              <Field label={t("Follow-up item", "بند المتابعة")}>
                <input
                  dir="auto"
                  value={fu.item}
                  onChange={(e) =>
                    setForm((f) => {
                      const followups = [...f.followups];
                      followups[i] = { ...followups[i], item: e.target.value };
                      return { ...f, followups };
                    })
                  }
                  className="w-full rounded-lg border border-line-2 bg-surface px-3 py-2 outline-none"
                />
              </Field>
              <Field label={t("Target date", "التاريخ المستهدف")}>
                <input
                  type="date"
                  value={fu.targetDate}
                  onChange={(e) =>
                    setForm((f) => {
                      const followups = [...f.followups];
                      followups[i] = { ...followups[i], targetDate: e.target.value };
                      return { ...f, followups };
                    })
                  }
                  className="w-full rounded-lg border border-line-2 bg-surface px-3 py-2 outline-none"
                />
              </Field>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("Remove follow-up", "إزالة المتابعة")}
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    followups: f.followups.filter((_, idx) => idx !== i),
                  }))
                }
              >
                {t("Remove", "إزالة")}
              </Button>
            </div>
          ))
        ) : (
          <p className="text-faint">{t("None yet.", "لا يوجد بعد.")}</p>
        )}
      </section>
    </Drawer>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

function Seg({
  options,
  labels,
  value,
  onChange,
}: {
  options: string[];
  labels: Record<string, string>;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="inline-flex overflow-hidden rounded-[6px] border border-line-2">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          aria-pressed={value === opt}
          aria-label={labels[opt] ?? opt}
          className={`cursor-pointer px-3 py-2 text-sm outline-none ${
            value === opt
              ? "bg-active font-medium text-ink"
              : "text-muted hover:bg-surface-2"
          }`}
          onClick={() => onChange(opt)}
        >
          {labels[opt] ?? opt}
        </button>
      ))}
    </div>
  );
}

function ChannelSeg({
  value,
  onChange,
}: {
  value: MeetingChannel;
  onChange: (v: MeetingChannel) => void;
}) {
  const uiLang = useLang();
  return (
    <div className="grid w-full grid-cols-3 overflow-hidden rounded-[6px] border border-line-2">
      {CHANNEL_OPTIONS.map((opt) => {
        const active = value === opt;
        return (
          <button
            key={opt}
            type="button"
            aria-pressed={active}
            aria-label={channelLabel(opt, uiLang)}
            title={channelLabel(opt, uiLang)}
            className={`inline-flex h-10 cursor-pointer items-center justify-center outline-none ${
              active ? "bg-active font-medium text-ink" : "text-muted hover:bg-surface-2"
            }`}
            onClick={() => onChange(opt)}
          >
            {opt === "Online" ? (
              <Monitor className="size-4" strokeWidth={1.75} aria-hidden />
            ) : opt === "Phone" ? (
              <Phone className="size-4" strokeWidth={1.75} aria-hidden />
            ) : (
              <span className="text-xs font-semibold tracking-wide">P2P</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Filled from the chosen employee(s) in HRX; shown, not edited. */
function ReadOnlyField({ label, value }: { label: string; value: string }) {
  const t = useT();
  return (
    <Field label={label}>
      <input
        readOnly
        tabIndex={-1}
        value={value}
        placeholder={t("Filled from the employee", "يُملأ من بيانات الموظف")}
        className="w-full cursor-default rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink outline-none placeholder:text-faint"
      />
    </Field>
  );
}

/** Search by name, code, department, unit or team, and pick from the person's HRX employees. */
function EmployeePicker({
  chosen,
  pool,
  canAdd,
  onAdd,
  onRemove,
}: {
  chosen: EmployeeRecord[];
  pool: EmployeeRecord[];
  canAdd: boolean;
  onAdd: (code: string) => void;
  onRemove: (code: string) => void;
}) {
  const t = useT();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const q = query.trim().toLowerCase();
  const matches = (q
    ? pool.filter((e) =>
        [e.name, e.code, e.department, e.unit, e.team].some((v) => v?.toLowerCase().includes(q)),
      )
    : pool
  ).slice(0, 50);

  function pick(e: EmployeeRecord) {
    onAdd(e.code);
    setQuery("");
    setActive(0);
    setOpen(false);
  }

  return (
    <div className="space-y-2">
      {chosen.length ? (
        <div className="flex flex-wrap gap-2">
          {chosen.map((e) => (
            <span
              key={e.code}
              className="inline-flex items-center gap-2 rounded-full bg-accent-soft py-1 ps-3 pe-1 text-sm text-accent"
            >
              <span>
                {e.name} <span className="num text-xs opacity-70">· {e.code}</span>
              </span>
              <button
                type="button"
                aria-label={t(`Remove ${e.name}`, `إزالة ${e.name}`)}
                className="grid size-5 cursor-pointer place-items-center rounded-full outline-none hover:bg-accent hover:text-accent-ink"
                onClick={() => onRemove(e.code)}
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {canAdd ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint"
            aria-hidden
          />
          <input
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-label={t("Search employees", "البحث عن موظف")}
            placeholder={t(
              `Search by name or code (${pool.length} available)`,
              `ابحث بالاسم أو الرمز (${pool.length} متاح)`,
            )}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActive((i) => Math.min(i + 1, matches.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (open && matches[active]) pick(matches[active]);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            className="w-full rounded-lg border border-line-2 bg-surface py-2 ps-9 pe-3 outline-none focus:border-accent"
          />
          {open ? (
            <ul
              id={listId}
              role="listbox"
              className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-line-2 bg-surface py-1 shadow-lg"
            >
              {matches.length ? (
                matches.map((e, i) => (
                  <li
                    key={e.code}
                    role="option"
                    aria-selected={i === active}
                    className={`cursor-pointer px-3 py-2 ${i === active ? "bg-surface-2" : ""}`}
                    onMouseEnter={() => setActive(i)}
                    // Pick before the input loses focus and closes the list.
                    onMouseDown={(ev) => {
                      ev.preventDefault();
                      pick(e);
                    }}
                  >
                    <p className="text-sm text-ink">
                      {e.name} <span className="num text-xs text-muted">· {e.code}</span>
                    </p>
                    <p className="text-xs text-muted">
                      {[e.department, e.unit, e.team].filter((v) => v && v !== "—").join(" · ")}
                    </p>
                  </li>
                ))
              ) : (
                <li className="px-3 py-2 text-sm text-muted">{t("No employee matches.", "لا يوجد موظف مطابق.")}</li>
              )}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
