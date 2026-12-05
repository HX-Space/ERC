import { auth } from "@/lib/auth";
import { canManageUsers } from "@/lib/rbac";
import { listEmployees, listManagers } from "@/repositories/employees";
import { hrxEnabled, lastHrxSync } from "@/lib/hrx-server";
import { DirectoryView } from "./components/DirectoryView";

export default async function DirectoryPage() {
  const session = await auth();
  const [employees, managers, lastSync] = await Promise.all([listEmployees(), listManagers(), lastHrxSync()]);

  return (
    <DirectoryView
      employees={employees}
      managers={managers}
      isAdmin={!!session?.user && canManageUsers(session.user.role)}
      hrxOn={hrxEnabled()}
      lastSync={lastSync}
    />
  );
}
