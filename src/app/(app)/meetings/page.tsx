import { auth } from "@/lib/auth";
import { canCreateMeetings } from "@/lib/rbac";
import { listEmployees } from "@/repositories/employees";
import { isOverdue } from "@/lib/followups";
import { listFollowups } from "@/repositories/followups";
import { listMeetings } from "@/repositories/meetings";
import { attachmentsEnabled, withAttachments } from "@/lib/attachments-server";
import { MeetingsView } from "./components/MeetingsView";

export default async function MeetingsPage() {
  const session = await auth();
  const [rawMeetings, rawFollowups, employees, attachmentsOn] = await Promise.all([
    listMeetings(),
    listFollowups(),
    listEmployees(),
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
      canCreate={canCreateMeetings(session!.user.role)}
      overdueCount={followups.filter((f) => isOverdue(f)).length}
      attachmentsOn={attachmentsOn}
    />
  );
}
