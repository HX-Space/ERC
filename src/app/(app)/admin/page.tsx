import { redirect } from "next/navigation";
import { currentSession } from "@/lib/session";
import { hrxUsers } from "@/lib/hrx-live";
import { can } from "@/lib/rbac";
import { AdminView } from "./components/AdminView";

export default async function AdminPage() {
  const session = await currentSession();
  if (!session?.user || !can(session.user, "erc.users.manage")) {
    redirect("/meetings");
  }

  const { issue, users } = await hrxUsers();

  return <AdminView users={users} hrxIssue={issue !== null} />;
}
