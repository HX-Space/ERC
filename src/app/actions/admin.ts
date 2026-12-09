"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { can } from "@/lib/rbac";
import { listManagers } from "@/repositories/employees";
import {
  createUser,
  setUserActive,
  isHrxUser,
  setUserPassword,
  updateUserRole,
} from "@/repositories/users";
import type { UserRole } from "@/types";

type Result = { ok: true } | { ok: false; error: string };

const ROLES = ["ADMIN", "ER", "HR", "MANAGER"] as const;

const createSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's full name."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(10, "Temporary password: at least 10 characters."),
  role: z.enum(ROLES),
  managerCode: z.string().trim().nullable().optional(),
});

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

export async function createUserAction(input: {
  email: string;
  name: string;
  password: string;
  role: UserRole;
  managerCode?: string | null;
}): Promise<Result> {
  const t = await getT();
  if (!(await adminSession())) {
    return { ok: false, error: t("Admin access required.", "تتطلب صلاحية المسؤول.") };
  }

  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const linkError = await checkManagerLink(parsed.data.role, parsed.data.managerCode);
  if (linkError) return { ok: false, error: linkError };

  try {
    await createUser({
      ...parsed.data,
      managerCode: parsed.data.role === "MANAGER" ? parsed.data.managerCode : null,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (/users_email_key|duplicate key/i.test(msg)) {
      return {
        ok: false,
        error: t("An account with this email already exists.", "يوجد حساب بهذا البريد الإلكتروني بالفعل."),
      };
    }
    return { ok: false, error: t("Could not create the user.", "تعذر إنشاء المستخدم.") };
  }
  revalidatePath("/admin");
  return { ok: true };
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

export async function resetUserPasswordAction(id: string, password: string): Promise<Result> {
  const t = await getT();
  if (!(await adminSession())) {
    return { ok: false, error: t("Admin access required.", "تتطلب صلاحية المسؤول.") };
  }
  if (await isHrxUser(id)) {
    return { ok: false, error: t("This account signs in with its HRX password.", "يسجّل هذا الحساب الدخول بكلمة مرور HRX.") };
  }
  if (typeof password !== "string" || password.length < 10) {
    return {
      ok: false,
      error: t("New password: at least 10 characters.", "كلمة المرور الجديدة: 10 أحرف على الأقل."),
    };
  }
  if (!(await setUserPassword(id, password))) {
    return { ok: false, error: t("User not found.", "المستخدم غير موجود.") };
  }
  return { ok: true };
}
