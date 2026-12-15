import { hrxEmployees } from "@/lib/hrx-live";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { isOverdue } from "@/lib/followups";
import { listFollowups } from "@/repositories/followups";
import { listMeetings } from "@/repositories/meetings";
import { attachmentsEnabled, withAttachments } from "@/lib/attachments-server";
import { MeetingsView } from "./components/MeetingsView";

export default async function MeetingsPage() {
  const session = await auth();
  const [{ employees }, rawMeetings, rawFollowups, attachmentsOn] = await Promise.all([
    hrxEmployees(),
    listMeetings(),
    listFollowups(),
    attachmentsEnabled(),
  ]);
  const [meetings, followups] = await Promise.all([
    withAttachments("meeting", rawMeetings),
    withAttachments("followup", rawFollowups),
  ]);

  return (
    <MeetingsView
      meetings={meetings}
      followups={followups}
      employees={employees}
      canCreate={can(session!.user, "erc.meetings.create")}
      overdueCount={followups.filter((f) => isOverdue(f)).length}
      attachmentsOn={attachmentsOn}
    />
  );
}
