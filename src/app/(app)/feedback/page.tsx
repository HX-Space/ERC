import { refreshEmployeesFromHrx } from "@/lib/hrx-live";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { FEEDBACK_CYCLE } from "@/lib/constants";
import { listEmployees, listManagers } from "@/repositories/employees";
import { listFeedbackForManager } from "@/repositories/feedback";
import { attachmentsEnabled, withAttachments } from "@/lib/attachments-server";
import { FeedbackView } from "./components/FeedbackView";

export default async function FeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ mgr?: string }>;
}) {
  const session = await auth();
  await refreshEmployeesFromHrx();
  const params = await searchParams;
  const managers = await listManagers();

  const managerCode =
    can(session!.user, "erc.feedback.any_team")
      ? params.mgr || session!.user.managerCode || managers[0]?.code || ""
      : session!.user.managerCode || "";

  const [team, feedback, attachmentsOn] = await Promise.all([
    listEmployees({ managerCode, status: "Active" }),
    managerCode
      ? listFeedbackForManager(managerCode, FEEDBACK_CYCLE).then((r) => withAttachments("feedback", r))
      : Promise.resolve([]),
    attachmentsEnabled(),
  ]);

  const manager = managers.find((m) => m.code === managerCode) ?? null;

  return (
    <FeedbackView
      managers={managers}
      manager={manager}
      team={team}
      feedback={feedback}
      isAdmin={can(session!.user, "erc.feedback.any_team")}
      cycle={FEEDBACK_CYCLE}
      attachmentsOn={attachmentsOn}
    />
  );
}
