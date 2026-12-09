import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { homeFor } from "@/lib/rbac";

/** Bare `/` always resolves to the user's home path so the URL matches the page. */
export default async function RootPage() {
  const session = await auth();
  if (!session?.user?.role) redirect("/login");
  redirect(homeFor(session.user));
}
