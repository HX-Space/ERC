import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listEmployees, listManagers } from "@/repositories/employees";
import { refreshEmployeesFromHrx } from "@/lib/hrx-live";
import { DirectoryView } from "./components/DirectoryView";

export default async function DirectoryPage() {
  const session = await auth();
  const issue = await refreshEmployeesFromHrx();
  const [employees, managers] = await Promise.all([listEmployees(), listManagers()]);

  return (
    <DirectoryView
      employees={employees}
      managers={managers}
      isAdmin={!!session?.user && can(session.user, "erc.directory.manage")}
      hrxIssue={issue !== null}
    />
  );
}
