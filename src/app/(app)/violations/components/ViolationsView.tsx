"use client";

import { useMemo, useState } from "react";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Pill } from "@/components/ui/pill";
import { useLang, useT } from "@/components/i18n/lang";
import { formatDate } from "@/lib/format";
import {
  CATEGORY_LABEL,
  ERC_STATUS_META,
  OPEN_ERC_STATUSES,
  SCOPE_LABEL,
  SUB_LABEL,
  SUGGESTED_LABEL,
  labelOf,
  nameIn,
  statusLabel,
  type ErcStatus,
  type ViolationCase,
} from "@/lib/violations";
import { ViolationDrawer } from "./ViolationDrawer";

type Tab = "waiting" | ErcStatus | "all";
const TABS: Tab[] = ["waiting", "received", "inv", "noaction", "warning", "penalty", "all"];

const inTab = (v: ViolationCase, tab: Tab) =>
  tab === "all" ? true : tab === "waiting" ? OPEN_ERC_STATUSES.includes(v.ercStatus) : v.ercStatus === tab;

export function ViolationsView({ cases, canUpdate }: { cases: ViolationCase[]; canUpdate: boolean }) {
  const t = useT();
  const lang = useLang();
  const [tab, setTab] = useState<Tab>("waiting");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [unit, setUnit] = useState("");
  const [category, setCategory] = useState("");
  const [openCode, setOpenCode] = useState<string | null>(null);

  const tabLabel = (k: Tab) =>
    k === "waiting"
      ? t("Waiting on ERC", "بانتظار ERC")
      : k === "all"
        ? t("All", "الكل")
        : statusLabel(k, lang);

  const departments = useMemo(
    () => [...new Set(cases.map((c) => nameIn(c.department, lang)).filter(Boolean))].sort(),
    [cases, lang],
  );
  const units = useMemo(
    () =>
      [
        ...new Set(
          cases
            .filter((c) => !department || nameIn(c.department, lang) === department)
            .map((c) => nameIn(c.unit, lang))
            .filter(Boolean),
        ),
      ].sort(),
    [cases, department, lang],
  );

  // Search, department, unit and category apply first; the tabs count what is left.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases.filter(
      (c) =>
        (!department || nameIn(c.department, lang) === department) &&
        (!unit || nameIn(c.unit, lang) === unit) &&
        (!category || c.category === category) &&
        (!q ||
          [c.code, c.ref, c.employeeCode, c.employee.en, c.employee.ar, c.department.en, c.department.ar, c.createdBy.en, c.createdBy.ar]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
  }, [cases, query, department, unit, category, lang]);

  const rows = filtered.filter((c) => inTab(c, tab));
  const waiting = cases.filter((c) => OPEN_ERC_STATUSES.includes(c.ercStatus)).length;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Violations", "المخالفات")}</h1>
          <p>
            {t(
              `Violations referred to ERC from MRP · ${waiting} waiting on ERC`,
              `المخالفات المحالة إلى ERC من MRP · ${waiting} بانتظار ERC`,
            )}
          </p>
        </div>
      </header>

      <Panel>
        <PanelHeader title={t("Cases", "الحالات")} />
        <div className="grid gap-2 border-b border-line px-4 py-3 sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,11rem))]">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Search code, ERC ref, employee, department or filer", "ابحث بالرمز أو مرجع ERC أو الموظف أو القسم أو مقدّم البلاغ")}
                aria-label={t("Search violations", "البحث في المخالفات")}
                className="field-control w-full rounded-lg outline-none"
              />
              <select
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setUnit("");
                }}
                aria-label={t("Department", "القسم")}
                className="field-control w-full rounded-lg outline-none"
              >
                <option value="">{t("All departments", "كل الأقسام")}</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                aria-label={t("Unit", "الوحدة")}
                className="field-control w-full rounded-lg outline-none"
              >
                <option value="">{t("All units", "كل الوحدات")}</option>
                {units.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label={t("Category", "الفئة")}
                className="field-control w-full rounded-lg outline-none"
              >
                <option value="">{t("All categories", "كل الفئات")}</option>
                {Object.keys(CATEGORY_LABEL).map((k) => (
                  <option key={k} value={k}>
                    {labelOf(CATEGORY_LABEL, k, lang)}
                  </option>
                ))}
              </select>
        </div>
        <div className="overflow-x-auto border-b border-line px-4 py-2.5">
          <div className="inline-flex overflow-hidden rounded-[6px] border border-line-2">
            {TABS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={tab === k}
                className={`cursor-pointer px-3 py-1.5 text-sm whitespace-nowrap outline-none ${
                  tab === k ? "bg-active font-medium text-ink" : "text-muted hover:bg-surface-2"
                }`}
                onClick={() => setTab(k)}
              >
                {tabLabel(k)} <span className="mono text-xs opacity-80">{filtered.filter((c) => inTab(c, k)).length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Case", "الحالة")}</th>
                <th>{t("Employee", "الموظف")}</th>
                <th>{t("Department", "القسم")}</th>
                <th>{t("Violation", "المخالفة")}</th>
                <th>{t("Incident", "الواقعة")}</th>
                <th>{t("Suggested action", "الإجراء المقترح")}</th>
                <th>{t("ERC status", "حالة ERC")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((c) => (
                  <tr key={c.code} data-clickable="true" onClick={() => setOpenCode(c.code)}>
                    <td>
                      <div className="mono font-medium">{c.ref}</div>
                      <div className="mono text-xs text-faint">{c.code}</div>
                      <div className="mono text-xs whitespace-nowrap text-faint">{formatDate(c.date || c.submittedAt, lang)}</div>
                    </td>
                    <td>
                      <div className="font-medium">{nameIn(c.employee, lang)}</div>
                      <div className="mono text-xs text-faint">{c.employeeCode}</div>
                    </td>
                    <td>
                      <div>
                        {nameIn(c.department, lang)}
                        {nameIn(c.unit, lang) ? ` · ${nameIn(c.unit, lang)}` : ""}
                      </div>
                      <div className="text-xs text-faint">
                        {t("Filed by", "قدّمه")} {nameIn(c.createdBy, lang)}
                      </div>
                    </td>
                    <td>
                      <div>{labelOf(CATEGORY_LABEL, c.category, lang)}</div>
                      <div className="text-xs text-muted">
                        {c.sub === "other" && c.subOther ? c.subOther : labelOf(SUB_LABEL, c.sub, lang)}
                      </div>
                      {c.scope && c.scope !== "internal" ? (
                        <Pill tone="risk" className="mt-1">
                          {labelOf(SCOPE_LABEL, c.scope, lang)}
                        </Pill>
                      ) : null}
                    </td>
                    <td className="max-w-[22rem]">
                      <p className="line-clamp-2 text-sm" dir="auto">
                        {c.description || "—"}
                      </p>
                    </td>
                    <td className="text-sm">{c.suggested ? labelOf(SUGGESTED_LABEL, c.suggested, lang) : "—"}</td>
                    <td>
                      <Pill tone={ERC_STATUS_META[c.ercStatus].tone}>
                        {statusLabel(c.ercStatus, lang)}
                      </Pill>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted">
                    {cases.length
                      ? t("No violations in this view.", "لا توجد مخالفات في هذا العرض.")
                      : t("No violations have been referred to ERC.", "لم تُحَل أي مخالفات إلى ERC.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <ViolationDrawer code={openCode} canUpdate={canUpdate} onClose={() => setOpenCode(null)} />
    </>
  );
}
