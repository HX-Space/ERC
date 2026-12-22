"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Paperclip } from "lucide-react";
import { loadViolationAction, sendErcUpdateAction } from "@/app/actions/violations";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Pill } from "@/components/ui/pill";
import { useToast } from "@/components/ui/toast";
import { useLang, useT } from "@/components/i18n/lang";
import { formatDate } from "@/lib/format";
import {
  CATEGORY_LABEL,
  DEDUCTION_STATUS_META,
  ERC_STATUSES,
  ERC_STATUS_META,
  IMPACT_LABEL,
  OPEN_ERC_STATUSES,
  PARTY_ROLE_LABEL,
  SCOPE_LABEL,
  SEVERITY_LABEL,
  SUB_LABEL,
  SUGGESTED_LABEL,
  YES_NO_LABEL,
  labelOf,
  nameIn,
  statusLabel,
  type EarlierCase,
  type ErcStatus,
  type ViolationDetail,
} from "@/lib/violations";

export function ViolationDrawer({
  code,
  canUpdate,
  onClose,
}: {
  code: string | null;
  canUpdate: boolean;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <Drawer open={Boolean(code)} title={t("Violation case", "حالة مخالفة")} onClose={onClose} width={900}>
      {/* Keyed by case, so opening another case starts from a clean state. */}
      {code ? <CaseBody key={code} code={code} canUpdate={canUpdate} /> : null}
    </Drawer>
  );
}

function CaseBody({ code, canUpdate }: { code: string; canUpdate: boolean }) {
  const t = useT();
  const [state, setState] = useState<{ data: ViolationDetail | null; error: string; version: number }>({
    data: null,
    error: "",
    version: 0,
  });

  useEffect(() => {
    let live = true;
    void loadViolationAction(code).then((r) => {
      if (live) setState((s) => ({ ...s, data: r.ok ? r.data : s.data, error: r.ok ? "" : r.error }));
    });
    return () => {
      live = false;
    };
  }, [code, state.version]);

  const reload = () => setState((s) => ({ ...s, version: s.version + 1 }));

  if (!state.data) {
    return state.error ? (
      <p className="text-sm text-risk">{state.error}</p>
    ) : (
      <p className="text-sm text-muted">{t("Loading the case…", "جارٍ تحميل الحالة…")}</p>
    );
  }
  return <CaseView v={state.data} canUpdate={canUpdate} onChanged={reload} />;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(8rem,12rem)_1fr] gap-3 py-1.5 text-sm">
      <div className="text-muted">{label}</div>
      <div dir="auto">{children || <span className="text-faint">—</span>}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[var(--radius)] border border-line bg-surface p-4">
      <h3 className="mb-2 text-sm">{title}</h3>
      {children}
    </section>
  );
}

function CaseView({ v, canUpdate, onChanged }: { v: ViolationDetail; canUpdate: boolean; onChanged: () => void }) {
  const t = useT();
  const lang = useLang();
  const fmt = (iso: string) => formatDate(iso, lang);
  const meta = ERC_STATUS_META[v.ercStatus];
  const locked = !OPEN_ERC_STATUSES.includes(v.ercStatus);

  return (
    <>
      <section className="rounded-[var(--radius)] border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="mono text-lg font-semibold">{v.ref}</div>
            <div className="mono text-xs text-faint">{v.code}</div>
          </div>
          <Pill tone={meta.tone}>{statusLabel(v.ercStatus, lang)}</Pill>
        </div>
        <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
          <Row label={t("Employee", "الموظف")}>
            {nameIn(v.employee, lang)} <span className="mono text-xs text-faint">{v.employeeCode}</span>
          </Row>
          <Row label={t("Job title", "المسمى الوظيفي")}>{v.jobTitle}</Row>
          <Row label={t("Department · Unit", "القسم · الوحدة")}>
            {[nameIn(v.department, lang), nameIn(v.unit, lang)].filter(Boolean).join(" · ")}
          </Row>
          <Row label={t("Filed by", "قدّمه")}>{nameIn(v.createdBy, lang)}</Row>
          <Row label={t("Referred to ERC", "تاريخ الإحالة")}>{fmt(v.submittedAt)}</Row>
          {v.ercNote ? <Row label={t("ERC summary", "ملخص ERC")}>{v.ercNote}</Row> : null}
          {v.penalty ? <Row label={t("Financial penalty", "الجزاء المالي")}>{v.penalty}</Row> : null}
        </div>
      </section>

      <Section title={t("Head of department's report", "بلاغ رئيس القسم")}>
        <Row label={t("Category", "الفئة")}>{labelOf(CATEGORY_LABEL, v.category, lang)}</Row>
        <Row label={t("Violation type", "نوع المخالفة")}>
          {v.sub === "other" && v.subOther ? v.subOther : labelOf(SUB_LABEL, v.sub, lang)}
        </Row>
        <Row label={t("Date and time", "التاريخ والوقت")}>
          {[fmt(v.date), v.time].filter((x) => x && x !== "–").join(" · ")}
        </Row>
        <Row label={t("Place", "المكان")}>{v.place}</Row>
        <Row label={t("What happened", "ما حدث")}>
          <span className="whitespace-pre-line">{v.description}</span>
        </Row>
        <Row label={t("Scope", "النطاق")}>{v.scope ? labelOf(SCOPE_LABEL, v.scope, lang) : ""}</Row>
        {v.scope && v.scope !== "internal" ? (
          <>
            <Row label={t("Client", "العميل")}>{v.client}</Row>
            <Row label={t("Client complaint", "شكوى من العميل")}>
              {v.clientComplaint ? labelOf(YES_NO_LABEL, v.clientComplaint, lang) : ""}
            </Row>
            <Row label={t("Severity", "الخطورة")}>{v.severity ? labelOf(SEVERITY_LABEL, v.severity, lang) : ""}</Row>
          </>
        ) : null}
        {v.impacts.length ? (
          <Row label={t("Impact", "الأثر")}>{v.impacts.map((i) => labelOf(IMPACT_LABEL, i, lang)).join("، ")}</Row>
        ) : null}
        <Row label={t("Parties", "الأطراف")}>
          {v.parties.length ? (
            <ul className="space-y-0.5">
              {v.parties.map((p, i) => (
                <li key={i}>
                  {nameIn(p.name, lang) || p.code} {p.code ? <span className="mono text-xs text-faint">{p.code}</span> : null}
                  <span className="text-muted"> · {labelOf(PARTY_ROLE_LABEL, p.role, lang)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Row>
        <Row label={t("Immediate action", "الإجراء الفوري")}>{v.immediate}</Row>
        <Row label={t("Employee confronted", "تمت مواجهة الموظف")}>
          {v.confronted ? labelOf(YES_NO_LABEL, v.confronted, lang) : ""}
        </Row>
        {v.confronted === "yes" ? <Row label={t("Employee's response", "رد الموظف")}>{v.employeeResponse}</Row> : null}
        <Row label={t("Suggested action", "الإجراء المقترح")}>
          {v.suggested ? labelOf(SUGGESTED_LABEL, v.suggested, lang) : ""}
        </Row>
        {v.files.length ? (
          <Row label={t("Attachments", "المرفقات")}>
            <ul className="space-y-1">
              {v.files.map((f) => (
                <li key={f.id}>
                  <a
                    href={`/api/violations/attachments/${encodeURIComponent(f.id)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-accent hover:underline"
                  >
                    <Paperclip className="size-3.5" strokeWidth={1.75} />
                    {f.name}
                  </a>
                </li>
              ))}
            </ul>
          </Row>
        ) : null}
      </Section>

      {canUpdate ? (
        locked ? (
          <Section title={t("ERC action", "إجراء ERC")}>
            <p className="text-sm text-muted">
              {t(
                `Final decision recorded (${statusLabel(v.ercStatus, "en")}). The case is locked.`,
                `تم تسجيل القرار النهائي (${statusLabel(v.ercStatus, "ar")}). الحالة مغلقة ولا يمكن تعديلها.`,
              )}
            </p>
          </Section>
        ) : v.canUpdate ? (
          <ErcUpdateForm v={v} onChanged={onChanged} />
        ) : null
      ) : null}

      <Section title={t("Earlier violations and deductions (last 6 months)", "مخالفات وخصومات سابقة (آخر 6 أشهر)")}>
        {v.earlier.length ? (
          <ul className="divide-y divide-line">
            {v.earlier.map((e) => (
              <li key={e.code} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <span className="mono font-medium">{e.ref || e.code}</span>{" "}
                  <span className="text-muted">
                    · {fmt(e.date || e.submittedAt)} · {labelOf(SUB_LABEL, e.sub, lang)}
                    {e.type === "ded"
                      ? ` · ${t("Direct deduction", "خصم مباشر")}${e.pct ? ` ${t(`${e.pct}% of basic`, `${e.pct}% من الأساسي`)}` : ""}`
                      : ""}
                  </span>
                </div>
                <EarlierStatus e={e} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t("No other violations or deductions in the last 6 months.", "لا توجد مخالفات أو خصومات أخرى في آخر 6 أشهر.")}</p>
        )}
      </Section>

      <Section title={t("History", "السجل")}>
        <ol className="space-y-3">
          {v.history.map((h, i) => (
            <li key={i} className="text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{nameIn(h.label, lang)}</span>
                {h.ercStatus ? <Pill tone={ERC_STATUS_META[h.ercStatus].tone}>{statusLabel(h.ercStatus, lang)}</Pill> : null}
              </div>
              <div className="text-xs text-faint">
                {nameIn(h.actor, lang)} · {fmt(h.at)}
              </div>
              {h.note ? (
                <p className="mt-1 text-muted" dir="auto">
                  {h.note}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

/** A direct deduction never reaches ERC, so it shows its approval status instead of an ERC one. */
function EarlierStatus({ e }: { e: EarlierCase }) {
  const lang = useLang();
  if (e.type !== "ded") return <Pill tone={ERC_STATUS_META[e.ercStatus].tone}>{statusLabel(e.ercStatus, lang)}</Pill>;
  const meta = DEDUCTION_STATUS_META[e.requestStatus];
  return <Pill tone={meta?.tone ?? "mute"}>{meta ? meta.label[lang === "ar" ? 1 : 0] : e.requestStatus}</Pill>;
}

function ErcUpdateForm({ v, onChanged }: { v: ViolationDetail; onChanged: () => void }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const { toast } = useToast();
  const [status, setStatus] = useState<ErcStatus>(v.ercStatus);
  const [penalty, setPenalty] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  function review() {
    if (status === "penalty" && !penalty.trim()) {
      toast(t("Write the financial penalty.", "اكتب الجزاء المالي."));
      return;
    }
    setConfirming(true);
  }

  async function send() {
    setSending(true);
    const r = await sendErcUpdateAction(v.code, { ercStatus: status, note, penalty });
    setSending(false);
    setConfirming(false);
    if (!r.ok) {
      toast(r.error);
      if (r.stale) {
        router.refresh();
        onChanged();
      }
      return;
    }
    toast(t(`ERC update sent for ${v.ref}.`, `تم إرسال تحديث ERC للحالة ${v.ref}.`));
    router.refresh();
    onChanged();
  }

  return (
    <Section title={t("ERC action", "إجراء ERC")}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-xs font-semibold text-muted">{t("New status", "الحالة الجديدة")}</span>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as ErcStatus);
              setConfirming(false);
            }}
            className="field-control rounded-lg outline-none"
            disabled={sending}
          >
            {ERC_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s, lang)}
              </option>
            ))}
          </select>
        </label>
        {status === "penalty" ? (
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-xs font-semibold text-muted">
              {t("Financial penalty (HRX sends it to Payroll)", "الجزاء المالي (يرسله HRX إلى Payroll)")}
            </span>
            <input
              type="text"
              value={penalty}
              onChange={(e) => {
                setPenalty(e.target.value);
                setConfirming(false);
              }}
              placeholder={t("e.g. one day deducted", "مثال: خصم يوم واحد")}
              className="field-control rounded-lg outline-none"
              disabled={sending}
              dir="auto"
            />
          </label>
        ) : null}
      </div>
      <label className="mt-3 flex flex-col gap-1.5 text-sm">
        <span className="text-xs font-semibold text-muted">
          {t("Summary for the head of department", "ملخص لرئيس القسم")}
        </span>
        <textarea
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setConfirming(false);
          }}
          rows={3}
          dir="auto"
          className="field-control rounded-lg outline-none"
          disabled={sending}
        />
      </label>

      {confirming ? (
        <div className="mt-4 rounded-lg border border-line-2 bg-bg p-3 text-sm" role="alertdialog" aria-label={t("Confirm the ERC update", "تأكيد تحديث ERC")}>
          <p className="font-medium">{t("Send this update to HRX?", "إرسال هذا التحديث إلى HRX؟")}</p>
          <dl className="mt-2 space-y-1">
            <div>
              <dt className="inline text-muted">{t("Case", "الحالة")}: </dt>
              <dd className="mono inline">
                {v.ref} · {v.code}
              </dd>
            </div>
            <div>
              <dt className="inline text-muted">{t("Employee", "الموظف")}: </dt>
              <dd className="inline">{nameIn(v.employee, lang)}</dd>
            </div>
            <div>
              <dt className="inline text-muted">{t("Violation", "المخالفة")}: </dt>
              <dd className="inline">{labelOf(SUB_LABEL, v.sub, lang)}</dd>
            </div>
            <div>
              <dt className="inline text-muted">{t("New status", "الحالة الجديدة")}: </dt>
              <dd className="inline">{statusLabel(status, lang)}</dd>
            </div>
            {status === "penalty" ? (
              <div>
                <dt className="inline text-muted">{t("Financial penalty", "الجزاء المالي")}: </dt>
                <dd className="inline">{penalty}</dd>
              </div>
            ) : null}
            <div>
              <dt className="inline text-muted">{t("Summary", "الملخص")}: </dt>
              <dd className="inline">{note.trim() || "—"}</dd>
            </div>
          </dl>
          {!OPEN_ERC_STATUSES.includes(status) ? (
            <p className="mt-2 text-xs text-warn">
              {t(
                "This is a final decision. The case is locked after it is sent.",
                "هذا قرار نهائي. تُغلق الحالة بعد إرساله ولا يمكن تعديلها.",
              )}
            </p>
          ) : null}
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={sending}>
              {t("Back", "رجوع")}
            </Button>
            <Button variant="primary" onClick={send} loading={sending}>
              {sending ? t("Sending…", "جارٍ الإرسال…") : t("Yes, send update", "نعم، أرسل التحديث")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex justify-end">
          <Button variant="primary" onClick={review}>
            {t("Send update", "إرسال التحديث")}
          </Button>
        </div>
      )}
    </Section>
  );
}
