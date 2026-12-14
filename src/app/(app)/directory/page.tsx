import { listEmployees, listManagers } from "@/repositories/employees";
import { refreshEmployeesFromHrx } from "@/lib/hrx-live";
import { DirectoryView } from "./components/DirectoryView";

export default async function DirectoryPage() {
  const issue = await refreshEmployeesFromHrx();
  const [employees, managers] = await Promise.all([listEmployees(), listManagers()]);

  return (
    <DirectoryView
      employees={employees}
      managers={managers}
      hrxIssue={issue !== null}
    />
  );
}
