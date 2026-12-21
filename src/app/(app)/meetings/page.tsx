import { hrxEmployees } from "@/lib/hrx-live";
import { currentSession } from "@/lib/session";
import { can } from "@/lib/rbac";
import { isOverdue } from "@/lib/followups";
import { listFollowups } from "@/repositories/followups";
import { listMeetings } from "@/repositories/meetings";
import { attachmentsEnabled } from "@/lib/attachments-server";
import { MeetingsView } from "./components/MeetingsView";

export default async function MeetingsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const params = await searchParams;
  const session = await currentSession();
  const [{ employees }, meetings, followups, attachmentsOn] = await Promise.all([
    hrxEmployees(),
    listMeetings(),
    listFollowups(),
    attachmentsEnabled(),
  ]);

  return (
    <MeetingsView
      meetings={meetings}
      followups={followups}
      employees={employees}
      canCreate={can(session!.user, "erc.meetings.create")}
      overdueCount={followups.filter((f) => isOverdue(f)).length}
      attachmentsOn={attachmentsOn}
      openNew={params.new === "true"}
    />
  );
}
