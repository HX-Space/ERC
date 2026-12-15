import { HrxPageLog } from "@/components/hrx-page-log";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { can, viewsFor } from "@/lib/rbac";
import { isOverdue } from "@/lib/followups";
import { ROLE_LABELS, ROLE_LABELS_AR } from "@/lib/constants";
import { APP_TIMEZONE } from "@/lib/format";
import { localeFor } from "@/lib/i18n";
import { getLang } from "@/lib/i18n-server";
import { listFollowups } from "@/repositories/followups";
import { AppShell } from "@/components/shell/app-sidebar";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const lang = await getLang();
  const followups = can(session.user, "erc.followups.view")
    ? await listFollowups()
    : [];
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
      userName={session.user.name ?? session.user.email ?? ""}
      roleLabel={
        lang === "ar"
          ? ROLE_LABELS_AR[session.user.role]
          : ROLE_LABELS[session.user.role]
      }
      todayLabel={todayLabel}
    >
      {children}
      <HrxPageLog />
    </AppShell>
  );
}
