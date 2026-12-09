import type { T } from "@/lib/i18n";

/** Text for a failed sign-in, by SignInError code (see lib/auth.ts). */
export function signInMessage(code: string | undefined, t: T): string {
  switch (code) {
    case "no_access":
      return t(
        "Your HRX account has no ERC role. Ask your HRX administrator to give you access.",
        "لا يملك حسابك في HRX دوراً في ERC. اطلب من مسؤول HRX منحك الصلاحية.",
      );
    case "hrx_down":
      return t("HRX ERP is not reachable right now. Try again shortly.", "تعذر الوصول إلى HRX ERP حالياً. حاول مرة أخرى بعد قليل.");
    case "hrx_config":
      return t(
        "ERC could not find the HRX sign-in service. Ask your administrator to check the HRX connection settings.",
        "تعذر على ERC العثور على خدمة تسجيل الدخول في HRX. اطلب من المسؤول التحقق من إعدادات الاتصال بـ HRX.",
      );
    case "launch":
      return t(
        "Your HRX session could not be verified. Open ERC again from HRX, or sign in below.",
        "تعذر التحقق من جلسة HRX. افتح ERC مرة أخرى من HRX أو سجّل الدخول أدناه.",
      );
    default:
      return t("Invalid email or password.", "البريد الإلكتروني أو كلمة المرور غير صحيحة.");
  }
}
