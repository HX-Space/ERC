"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { can } from "@/lib/rbac";
import { listManagers } from "@/repositories/employees";
import { setUserActive, isHrxUser, updateUserRole } from "@/repositories/users";
import type { UserRole } from "@/types";

type Result = { ok: true } | { ok: false; error: string };

const ROLES = ["ADMIN", "ER", "HR", "MANAGER"] as const;

async function adminSession() {
  const session = await auth();
  if (!session?.user || !can(session.user, "erc.users.manage")) return null;
  return session.user;
}

async function checkManagerLink(role: UserRole, managerCode: string | null | undefined) {
  if (role !== "MANAGER") return null;
  const t = await getT();
  if (!managerCode) {
    return t(
      "Choose which manager in the directory this account belongs to.",
      "اختر المدير في الدليل الذي ينتمي إليه هذا الحساب.",
    );
  }
  const managers = await listManagers();
  if (!managers.some((m) => m.code === managerCode)) {
    return t("That manager code is not in the directory.", "رمز المدير غير موجود في الدليل.");
  }
  return null;
}

export async function updateUserRoleAction(input: {
  id: string;
  role: UserRole;
  managerCode: string | null;
}): Promise<Result> {
  const t = await getT();
  const me = await adminSession();
  if (!me) return { ok: false, error: t("Admin access required.", "تتطلب صلاحية المسؤول.") };
  if (input.id === me.id && input.role !== "ADMIN") {
    return { ok: false, error: t("You cannot remove your own admin role.", "لا يمكنك إزالة دور المسؤول الخاص بك.") };
  }
  if (await isHrxUser(input.id)) {
    return { ok: false, error: t("This account is managed in HRX ERP. Change its role there.", "هذا الحساب مُدار في HRX ERP. غيّر دوره من هناك.") };
  }
  if (!ROLES.includes(input.role)) return { ok: false, error: t("Unknown role.", "الدور غير معروف.") };
  const linkError = await checkManagerLink(input.role, input.managerCode);
  if (linkError) return { ok: false, error: linkError };

  await updateUserRole(input.id, input.role, input.role === "MANAGER" ? input.managerCode : null);
  revalidatePath("/admin");
  return { ok: true };
}

export async function setUserActiveAction(id: string, isActive: boolean): Promise<Result> {
  const t = await getT();
  const me = await adminSession();
  if (!me) return { ok: false, error: t("Admin access required.", "تتطلب صلاحية المسؤول.") };
  if (id === me.id && !isActive) {
    return { ok: false, error: t("You cannot disable your own account.", "لا يمكنك تعطيل حسابك الخاص.") };
  }
  await setUserActive(id, isActive);
  revalidatePath("/admin");
  return { ok: true };
}
