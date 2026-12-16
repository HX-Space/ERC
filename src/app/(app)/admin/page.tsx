import { redirect } from "next/navigation";
import { currentSession } from "@/lib/session";
import { refreshUsersFromHrx } from "@/lib/hrx-live";
import { can } from "@/lib/rbac";
import { listUsers } from "@/repositories/users";
import { AdminView } from "./components/AdminView";

export default async function AdminPage() {
  const session = await currentSession();
  if (!session?.user || !can(session.user, "erc.users.manage")) {
    redirect("/meetings");
  }

  const issue = await refreshUsersFromHrx();
  const users = await listUsers();

  return <AdminView users={users} hrxIssue={issue !== null} />;
}
