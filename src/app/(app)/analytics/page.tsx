import { HrxPageLog } from "@/components/hrx-page-log";
import { hrxEmployees } from "@/lib/hrx-live";
import { listFollowups } from "@/repositories/followups";
import { listMeetings } from "@/repositories/meetings";
import { AnalyticsView } from "./components/AnalyticsView";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ department?: string }>;
}) {
  const { department = "" } = await searchParams;
  const [{ employees, departments }, meetings, followups] = await Promise.all([
    hrxEmployees(),
    listMeetings(),
    listFollowups(),
  ]);

  return (
    <>
      <AnalyticsView
        meetings={meetings}
        followups={followups}
        employees={employees}
        departments={departments}
        initialDepartment={departments.includes(department) ? department : ""}
      />
      <HrxPageLog />
    </>
  );
}
