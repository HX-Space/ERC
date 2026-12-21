import { currentSession } from "@/lib/session";
import { can } from "@/lib/rbac";
import { listViolations } from "@/repositories/violations";
import { ViolationsView } from "./components/ViolationsView";

export default async function ViolationsPage() {
  const session = await currentSession();
  const cases = await listViolations();
  return <ViolationsView cases={cases} canUpdate={can(session!.user, "erc.violations.update")} />;
}
