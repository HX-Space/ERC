import { HrxPageLog } from "@/components/hrx-page-log";
import { hrxEmployees } from "@/lib/hrx-live";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { FEEDBACK_CYCLE } from "@/lib/constants";
import { listFeedbackForCycle } from "@/repositories/feedback";
import { attachmentsEnabled } from "@/lib/attachments-server";
import { FeedbackView } from "./components/FeedbackView";

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ mgr?: string }>;
}) {
  const session = await auth();
  const params = await searchParams;
  const { employees, managers } = await hrxEmployees();

  const managerCode = can(session!.user, "erc.feedback.any_team")
    ? params.mgr || session!.user.managerCode || managers[0]?.code || ""
    : session!.user.managerCode || "";

  const team = employees.filter(
    (e) => e.managerCode === managerCode && e.status === "Active",
  );
  const [feedback, attachmentsOn] = await Promise.all([
    managerCode
      ? listFeedbackForCycle(
          FEEDBACK_CYCLE,
          can(session!.user, "erc.feedback.any_team") ? managerCode : undefined,
        )
      : Promise.resolve([]),
    attachmentsEnabled(),
  ]);

  const manager = managers.find((m) => m.code === managerCode) ?? null;

  return (
    <>
      <FeedbackView
        managers={managers}
        manager={manager}
        team={team}
        feedback={feedback}
        isAdmin={can(session!.user, "erc.feedback.any_team")}
        cycle={FEEDBACK_CYCLE}
        attachmentsOn={attachmentsOn}
      />
      <HrxPageLog />
    </>
  );
}
