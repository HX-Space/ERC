import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import {
  listDepartments,
  listEmployees,
  listTitles,
} from "@/repositories/employees";
import { listFeedbackForEmployee } from "@/repositories/feedback";
import { listFollowupsForEmployee } from "@/repositories/followups";
import { listMeetingsForEmployee } from "@/repositories/meetings";
import { withAttachments } from "@/lib/attachments-server";
import { hrxEnabled } from "@/lib/hrx-server";
import { EmployeesView } from "./components/EmployeesView";

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const session = await auth();
  const params = await searchParams;
  const employees = await listEmployees();
  const code = params.code || employees[0]?.code || "";
  const [departments, titles, meetings, feedback, followups] = await Promise.all([
    listDepartments(),
    listTitles(),
    code ? listMeetingsForEmployee(code).then((r) => withAttachments("meeting", r)) : Promise.resolve([]),
    code ? listFeedbackForEmployee(code).then((r) => withAttachments("feedback", r)) : Promise.resolve([]),
    code ? listFollowupsForEmployee(code).then((r) => withAttachments("followup", r)) : Promise.resolve([]),
  ]);

  return (
    <EmployeesView
      employees={employees}
      departments={departments}
      titles={titles}
      selectedCode={code}
      meetings={meetings}
      feedback={feedback}
      followups={followups}
      canClose={can(session!.user, "erc.followups.close")}
      canSyncProfile={hrxEnabled() && session!.user.hrx && can(session!.user, "erc.history.sync_profile")}
    />
  );
}
