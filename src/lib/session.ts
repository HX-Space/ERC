import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { canAccessView, homeFor } from "@/lib/rbac";
import type { AppView, SessionUser } from "@/types";

/**
 * The session, read once per request. Each read checks the account in the database, so pages,
 * the layout and helpers share this one instead of calling auth() themselves.
 */
export const currentSession = cache(() => auth());

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await currentSession();
  const user = session?.user;
  if (!user?.id || !user.role) return null;
  return {
    id: user.id,
    email: user.email ?? "",
    name: user.name ?? "",
    role: user.role,
    managerCode: user.managerCode ?? null,
    permissions: user.permissions ?? [],
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireView(view: AppView): Promise<SessionUser> {
  const user = await requireUser();
  if (!canAccessView(user, view)) redirect(homeFor(user));
  return user;
}
