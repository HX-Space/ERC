import { ROLE_HOME, ROLE_VIEWS, VIEW_META } from "@/lib/constants";
import { ROLE_PERMISSIONS, VIEW_PERMISSIONS, type Permission } from "@/lib/permissions";
import type { AppView, UserRole } from "@/types";

/** Who is acting: their role (label, ordering) and effective permissions (what they may do). */
export type Actor = { role: UserRole; permissions?: readonly string[] | null };

const ALL_VIEWS = Object.keys(VIEW_PERMISSIONS) as AppView[];

export function permissionsOf(actor: Actor): readonly string[] {
  return actor.permissions ?? ROLE_PERMISSIONS[actor.role];
}

export function can(actor: Actor, permission: Permission): boolean {
  return permissionsOf(actor).includes(permission);
}

export function canAccessView(actor: Actor, view: AppView): boolean {
  return VIEW_PERMISSIONS[view].some((p) => can(actor, p));
}

/** Pages this actor may open: the role's usual order first, then anything extra HRX granted. */
function allowedViews(actor: Actor): AppView[] {
  const ordered = [...ROLE_VIEWS[actor.role], ...ALL_VIEWS.filter((v) => !ROLE_VIEWS[actor.role].includes(v))];
  return ordered.filter((v) => canAccessView(actor, v));
}

export function viewsFor(actor: Actor) {
  return allowedViews(actor).map((view) => ({ view, ...VIEW_META[view] }));
}

export function homeFor(actor: Actor): string {
  if (canAccessView(actor, pathToView(ROLE_HOME[actor.role]) ?? "dashboard")) return ROLE_HOME[actor.role];
  const first = allowedViews(actor)[0];
  return first ? VIEW_META[first].href : "/login";
}

export function pathToView(pathname: string): AppView | null {
  const segment = pathname.split("/").filter(Boolean)[0];
  if (!segment) return null;
  const match = (Object.keys(VIEW_META) as AppView[]).find(
    (view) => VIEW_META[view].href === `/${segment}`,
  );
  return match ?? null;
}
