"use client";

import { useRouter } from "next/navigation";
import { setUserActiveAction, updateUserRoleAction } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Pill } from "@/components/ui/pill";
import { useToast } from "@/components/ui/toast";
import { useLang, useT } from "@/components/i18n/lang";
import { ROLE_LABELS, ROLE_LABELS_AR } from "@/lib/constants";
import type { UserRecord, UserRole } from "@/types";

const ROLES: UserRole[] = ["ADMIN", "ER", "HR", "MANAGER"];

export function AdminView({ users, hrxIssue = false }: { users: UserRecord[]; hrxIssue?: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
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
              "HRX ERP decides who can use ERC and with which role. This list is read from HRX each time the page opens.",
              "يحدد HRX ERP من يستخدم ERC وبأي دور. تُقرأ هذه القائمة من HRX في كل مرة تُفتح فيها الصفحة.",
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
                <th className="px-3 py-2">{t("Actions", "الإجراءات")}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-3 font-medium">{u.name}</td>
                  <td className="px-3 py-3">{u.email}</td>
                  <td className="px-3 py-3">
                    <select
                      aria-label={t(`Role for ${u.name}`, `الدور لـ ${u.name}`)}
                      className="rounded-lg border border-line-2 px-2 py-1 outline-none"
                      value={u.role}
                      onChange={async (e) => {
                        const result = await updateUserRoleAction({
                          id: u.id,
                          role: e.target.value as UserRole,
                          managerCode: u.managerCode,
                        });
                        toast(result.ok ? t("Role updated.", "تم تحديث الدور.") : result.error);
                        router.refresh();
                      }}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {roleLabel(r)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="mono px-3 py-3">{u.managerCode ?? "—"}</td>
                  <td className="px-3 py-3">
                    <Pill tone={u.isActive ? "ok" : "mute"}>
                      {u.isActive ? t("Active", "نشط") : t("Disabled", "معطّل")}
                    </Pill>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant={u.isActive ? "danger" : "primary"}
                      aria-label={
                        u.isActive
                          ? t(`Disable ${u.name}`, `تعطيل ${u.name}`)
                          : t(`Enable ${u.name}`, `تفعيل ${u.name}`)
                      }
                      onClick={async () => {
                        const result = await setUserActiveAction(u.id, !u.isActive);
                        toast(
                          !result.ok
                            ? result.error
                            : u.isActive
                              ? t("User disabled.", "تم تعطيل المستخدم.")
                              : t("User enabled.", "تم تفعيل المستخدم."),
                        );
                        router.refresh();
                      }}
                    >
                      {u.isActive ? t("Disable", "تعطيل") : t("Enable", "تفعيل")}
                    </Button>
                    </div>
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

