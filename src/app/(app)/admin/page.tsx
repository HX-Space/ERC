import { HrxPageLog } from "@/components/hrx-page-log";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { refreshUsersFromHrx } from "@/lib/hrx-live";
import { can } from "@/lib/rbac";
import { listUsers } from "@/repositories/users";
import { AdminView } from "./components/AdminView";

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.users.manage")) {
    redirect("/meetings");
  }

  const issue = await refreshUsersFromHrx();
  const users = await listUsers();

  return (
    <>
      <AdminView users={users} hrxIssue={issue !== null} />
      <HrxPageLog />
    </>
  );
}
