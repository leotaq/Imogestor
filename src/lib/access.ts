import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { auth } from "@/auth";

export async function requireUser(allowedRoles?: readonly Role[]) {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  if ((!allowedRoles && ["GESTOR_CONTRATOS","VISTORIADOR"].includes(session.user.role)) || (allowedRoles && !allowedRoles.includes(session.user.role))) {
    redirect("/acesso-negado");
  }

  return session.user;
}
