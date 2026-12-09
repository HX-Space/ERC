import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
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
      isAdmin={!!session?.user && can(session.user, "erc.directory.manage")}
      canSync={!!session?.user && can(session.user, "erc.directory.sync_hrx")}
      hrxOn={hrxEnabled()}
      lastSync={lastSync}
    />
  );
}
