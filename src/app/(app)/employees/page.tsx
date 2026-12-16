import { currentSession } from "@/lib/session";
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
  const session = await currentSession();
  const params = await searchParams;
  const recordsFor = (code: string) =>
    Promise.all([listMeetingsForEmployee(code), listFeedbackForEmployee(code), listFollowupsForEmployee(code)]);
  // The employee in the link is read alongside the employee list, so both HRX waits overlap.
  const linked = params.code ? recordsFor(params.code) : null;
  linked?.catch(() => {}); // used (and its errors seen) only if that employee is allowed
  const { employees, departments, titles } = await hrxEmployees();
  // Only an employee HRX returned for this person; any other code in the link is ignored.
  const code = employees.some((e) => e.code === params.code) ? params.code! : employees[0]?.code || "";
  const [meetings, feedback, followups] = !code
    ? [[], [], []]
    : await (code === params.code && linked ? linked : recordsFor(code));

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
    />
  );
}
