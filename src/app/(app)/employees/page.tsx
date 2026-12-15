import { HrxPageLog } from "@/components/hrx-page-log";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listFeedbackForEmployee } from "@/repositories/feedback";
import { listFollowupsForEmployee } from "@/repositories/followups";
import { listMeetingsForEmployee } from "@/repositories/meetings";
import { hrxEmployees } from "@/lib/hrx-live";
import { EmployeesView } from "./components/EmployeesView";

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const session = await auth();
  const params = await searchParams;
  const { employees, departments, titles } = await hrxEmployees();
  // Only an employee HRX returned for this person; any other code in the link is ignored.
  const code = employees.some((e) => e.code === params.code)
    ? params.code!
    : employees[0]?.code || "";
  const [meetings, feedback, followups] = await Promise.all([
    code ? listMeetingsForEmployee(code) : Promise.resolve([]),
    code ? listFeedbackForEmployee(code) : Promise.resolve([]),
    code ? listFollowupsForEmployee(code) : Promise.resolve([]),
  ]);

  return (
    <>
      <EmployeesView
        employees={employees}
        departments={departments}
        titles={titles}
        selectedCode={code}
        meetings={meetings}
        feedback={feedback}
        followups={followups}
        canClose={can(session!.user, "erc.followups.close")}
      />
      <HrxPageLog />
    </>
  );
}
