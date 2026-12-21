import { redirect } from "next/navigation";
import { currentSession } from "@/lib/session";
import { can, viewsFor } from "@/lib/rbac";
import { isOverdue } from "@/lib/followups";
import { ROLE_LABELS, ROLE_LABELS_AR } from "@/lib/constants";
import { APP_TIMEZONE } from "@/lib/format";
import { localeFor } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { listFollowups } from "@/repositories/followups";
import { violationsWaiting } from "@/repositories/violations";
import { AppShell } from "@/components/shell/app-sidebar";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await currentSession();
  if (!session?.user) redirect("/login");

  const lang = await getLang();
  const [followups, waitingCount] = await Promise.all([
    can(session.user, "erc.followups.view") ? listFollowups() : [],
    can(session.user, "erc.violations.view") ? violationsWaiting() : 0,
  ]);
  const overdueCount = followups.filter((f) => isOverdue(f)).length;
  const items = viewsFor(session.user);
  const todayLabel = new Date().toLocaleDateString(localeFor(lang), {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: APP_TIMEZONE,
  });

  return (
    <AppShell
      items={items}
      overdueCount={overdueCount}
      waitingCount={waitingCount}
      userName={session.user.name ?? session.user.email ?? ""}
      roleLabel={
        lang === "ar" ? ROLE_LABELS_AR[session.user.role] : ROLE_LABELS[session.user.role]
      }
      todayLabel={todayLabel}
    >
      {children}
    </AppShell>
  );
}
