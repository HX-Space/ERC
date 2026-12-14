"use client";

import { useMemo, useState } from "react";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Pill } from "@/components/ui/pill";
import { useT } from "@/components/i18n/lang";
import type { EmployeeRecord, ManagerRecord } from "@/types";

const input =
  "h-9 w-full rounded-[6px] border border-line-2 bg-surface px-3 text-[14px] outline-none focus:border-accent";

/** Read-only: employees are managed in HRX ERP. */
export function DirectoryView({
  employees,
  managers,
  hrxIssue = false,
}: {
  employees: EmployeeRecord[];
  managers: ManagerRecord[];
  hrxIssue?: boolean;
}) {
  const t = useT();
  const [q, setQ] = useState("");

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return employees;
    return employees.filter((e) =>
      [e.code, e.name, e.title, e.department, e.team, e.managerName ?? ""].join(" ").toLowerCase().includes(s),
    );
  }, [employees, q]);

  const statusLabel = (s: string) => (s === "Active" ? t("Active", "نشط") : t("Inactive", "غير نشط"));

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Directory", "الدليل")}</h1>
          <p>
            {t(
              `${employees.length} employees · ${managers.length} managers, from HRX ERP. Employees are added and changed in HRX.`,
              `${employees.length} موظف · ${managers.length} مدير، من HRX ERP. تتم إضافة الموظفين وتعديلهم في HRX.`,
            )}
          </p>
          {hrxIssue ? (
            <p className="mt-1 text-[12px] text-warn!">
              {t(
                "HRX is not reachable right now, so this list may be out of date.",
                "تعذر الوصول إلى HRX حالياً، لذا قد لا تكون هذه القائمة محدّثة.",
              )}
            </p>
          ) : null}
        </div>
      </header>

      <Panel>
        <PanelHeader title={t("People", "الأشخاص")}>
          <input
            aria-label={t("Search directory", "البحث في الدليل")}
            placeholder={t("Search name, code, team or manager", "ابحث بالاسم أو الرمز أو الفريق أو المدير")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`${input} max-w-[300px]`}
          />
        </PanelHeader>
        {employees.length === 0 ? (
          <div className="px-5 pb-5">
            <p className="rounded-[8px] border border-dashed border-line-2 px-4 py-3 text-[14px] text-muted">
              {t("HRX returned no employees for your account.", "لم يُرجع HRX أي موظفين لحسابك.")}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[900px]">
              <thead>
                <tr>
                  <th>{t("Code", "الرمز")}</th>
                  <th>{t("Name", "الاسم")}</th>
                  <th>{t("Title", "المسمى الوظيفي")}</th>
                  <th>{t("Department", "القسم")}</th>
                  <th>{t("Unit", "الوحدة")}</th>
                  <th>{t("Team", "الفريق")}</th>
                  <th>{t("Manager", "المدير")}</th>
                  <th>{t("Status", "الحالة")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.code}>
                    <td className="mono whitespace-nowrap text-muted">{e.code}</td>
                    <td className="text-ink">{e.name}</td>
                    <td>{e.title}</td>
                    <td>{e.department}</td>
                    <td>{e.unit}</td>
                    <td>{e.team}</td>
                    <td className="whitespace-nowrap">
                      {e.managerName} <span className="mono text-[12px] text-muted">{e.managerCode}</span>
                    </td>
                    <td>
                      <Pill tone={e.status === "Active" ? "ok" : "mute"}>{statusLabel(e.status)}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

    </>
  );
}
