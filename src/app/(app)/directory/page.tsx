import { HrxPageLog } from "@/components/hrx-page-log";
import { hrxEmployees } from "@/lib/hrx-live";
import { DirectoryView } from "./components/DirectoryView";

export default async function DirectoryPage() {
  const { issue, employees, managers } = await hrxEmployees();

  return (
    <>
      <DirectoryView
        employees={employees}
        managers={managers}
        hrxIssue={issue !== null}
      />
      <HrxPageLog />
    </>
  );
}
