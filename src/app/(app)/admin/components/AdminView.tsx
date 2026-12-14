"use client";

import { Panel, PanelHeader } from "@/components/ui/panel";
import { Pill } from "@/components/ui/pill";
import { useLang, useT } from "@/components/i18n/lang";
import { ROLE_LABELS, ROLE_LABELS_AR } from "@/lib/constants";
import type { UserRecord, UserRole } from "@/types";

export function AdminView({ users, hrxIssue = false }: { users: UserRecord[]; hrxIssue?: boolean }) {
  const t = useT();
  const lang = useLang();
  const roleLabel = (r: UserRole) => (lang === "ar" ? ROLE_LABELS_AR[r] : ROLE_LABELS[r]);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Admin", "الإدارة")}</h1>
          <p>{t("Users, roles, and access across the workspace.", "المستخدمون والأدوار والصلاحيات في مساحة العمل.")}</p>
          <p className="mt-1 text-[12px]">
            {t(
              "HRX ERP decides who can use ERC, with which role, and who is disabled. Change them in HRX; this list is read from HRX each time the page opens.",
              "يحدد HRX ERP من يستخدم ERC وبأي دور ومن هو معطّل. غيّرها من HRX؛ تُقرأ هذه القائمة من HRX في كل مرة تُفتح فيها الصفحة.",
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
        <PanelHeader title={t("Users", "المستخدمون")} />
        <div className="overflow-x-auto">
          <table className="w-full text-start">
            <thead>
              <tr className="border-b border-line text-[12px] text-muted">
                <th className="px-3 py-2">{t("Name", "الاسم")}</th>
                <th className="px-3 py-2">{t("Email", "البريد الإلكتروني")}</th>
                <th className="px-3 py-2">{t("Role", "الدور")}</th>
                <th className="px-3 py-2">{t("Manager", "المدير")}</th>
                <th className="px-3 py-2">{t("Status", "الحالة")}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-3 font-medium">{u.name}</td>
                  <td className="px-3 py-3">{u.email}</td>
                  <td className="px-3 py-3">
                    {roleLabel(u.role)}
                  </td>
                  <td className="mono px-3 py-3">{u.managerCode ?? "—"}</td>
                  <td className="px-3 py-3">
                    <Pill tone={u.isActive ? "ok" : "mute"}>
                      {u.isActive ? t("Active", "نشط") : t("Disabled", "معطّل")}
                    </Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

    </>
  );
}

