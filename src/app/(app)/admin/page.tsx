import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { hrxEnabled, lastHrxUsersSync } from "@/lib/hrx-server";
import { can } from "@/lib/rbac";
import { listManagers } from "@/repositories/employees";
import { listUsers } from "@/repositories/users";
import { AdminView } from "./components/AdminView";

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.users.manage")) {
    redirect("/meetings");
  }

  const [users, managers, lastSync] = await Promise.all([listUsers(), listManagers(), lastHrxUsersSync()]);

  return <AdminView users={users} managers={managers} hrxOn={hrxEnabled()} lastSync={lastSync} />;
}
