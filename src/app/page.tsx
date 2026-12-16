import { redirect } from "next/navigation";
import { currentSession } from "@/lib/session";
import { homeFor } from "@/lib/rbac";

/** Bare `/` always resolves to the user's home path so the URL matches the page. */
export default async function RootPage() {
  const session = await currentSession();
  if (!session?.user?.role) redirect("/login");
  redirect(homeFor(session.user));
}
