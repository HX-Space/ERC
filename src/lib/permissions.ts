import type { AppView, UserRole } from "@/types";

/**
 * ERC permission keys. HRX ERP is the source of truth: for users who sign in through HRX,
 * the effective list comes from HRX (docs/erc-roles-permissions.json). The role defaults below
 * are a fallback for a role HRX sends without its own list.
 */
export const PERMISSIONS = [
  "erc.overview.view",
  "erc.meetings.view",
  "erc.meetings.create",
  "erc.followups.view",
  "erc.followups.close",
  "erc.history.view",
  "erc.history.sync_profile",
  "erc.violations.view",
  "erc.violations.update",
  "erc.directory.view",
  "erc.directory.manage",
  "erc.directory.sync_hrx",
  "erc.analytics.view",
  "erc.feedback.own_team",
  "erc.feedback.any_team",
  "erc.attachments.view_all",
  "erc.users.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const KNOWN = new Set<string>(PERMISSIONS);
export const isPermission = (v: unknown): v is Permission => typeof v === "string" && KNOWN.has(v);

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: [...PERMISSIONS],
  ER: [
    "erc.overview.view",
    "erc.meetings.view",
    "erc.meetings.create",
    "erc.followups.view",
    "erc.followups.close",
    "erc.history.view",
    "erc.history.sync_profile",
    "erc.violations.view",
    "erc.violations.update",
    "erc.directory.view",
    "erc.attachments.view_all",
  ],
  HR: [
    "erc.overview.view",
    "erc.followups.view",
    "erc.history.view",
    "erc.violations.view",
    "erc.analytics.view",
    "erc.attachments.view_all",
  ],
  MANAGER: ["erc.feedback.own_team"],
};

/** A page opens when the user holds ANY of its permissions. Order = sidebar order. */
export const VIEW_PERMISSIONS: Record<AppView, Permission[]> = {
  dashboard: ["erc.overview.view"],
  meetings: ["erc.meetings.view"],
  "follow-ups": ["erc.followups.view"],
  violations: ["erc.violations.view"],
  employees: ["erc.history.view"],
  directory: ["erc.directory.view"],
  analytics: ["erc.analytics.view"],
  feedback: ["erc.feedback.own_team", "erc.feedback.any_team"],
  admin: ["erc.users.manage"],
};
