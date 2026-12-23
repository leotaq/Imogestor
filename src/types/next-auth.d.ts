import type { DefaultSession } from "next-auth";
import type { Role } from "@/generated/prisma/enums";

declare module "next-auth" {
  interface User {
    sessionVersion?: number;
  }

  interface Session {
    user: DefaultSession["user"] & { id: string; role: Role; roles?: Role[] };
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    role?: Role;
    roles?: Role[];
    sessionVersion?: number;
  }
}
