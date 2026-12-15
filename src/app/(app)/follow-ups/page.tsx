import { HrxPageLog } from "@/components/hrx-page-log";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listFollowups } from "@/repositories/followups";
import { attachmentsEnabled } from "@/lib/attachments-server";
import { FollowupsView } from "./components/FollowupsView";

const FILTERS = ["Open", "Overdue", "Closed", "All"] as const;

export default async function FollowupsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const session = await auth();
  const { filter } = await searchParams;
  const initialFilter =
    FILTERS.find((f) => f.toLowerCase() === filter?.toLowerCase()) ?? "Open";
  const [followups, attachmentsOn] = await Promise.all([
    listFollowups(),
    attachmentsEnabled(),
  ]);

  return (
    <>
      <FollowupsView
        followups={followups}
        canClose={can(session!.user, "erc.followups.close")}
        initialFilter={initialFilter}
        attachmentsOn={attachmentsOn}
      />
      <HrxPageLog />
    </>
  );
}
