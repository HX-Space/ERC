import type { DefaultSession } from "next-auth";
import type { UserRole } from "@/types";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: UserRole;
      managerCode: string | null;
      permissions: string[];
      /** Signed in through HRX ERP (not a local break-glass account). */
      hrx: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    role: UserRole;
    managerCode: string | null;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: UserRole;
    managerCode?: string | null;
    permissions?: string[];
    /** HRX ERC access token. Lives only inside the encrypted session cookie. */
    hrxToken?: string | null;
    hrxCheckedAt?: number;
  }
}
