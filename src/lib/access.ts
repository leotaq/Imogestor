import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { auth } from "@/auth";

export async function requireUser(allowedRoles?: readonly Role[]) {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  if (
    (!allowedRoles &&
      ["GESTOR_CONTRATOS", "VISTORIADOR", "RH"].includes(session.user.role)) ||
    (allowedRoles && !allowedRoles.includes(session.user.role))
  ) {
    redirect("/acesso-negado");
  }

  return session.user;
}

// Only pages with a dedicated nonfinancial projection may opt in.
export async function requireOverview(allowed?: readonly Role[]) {
  const session = await auth();
  if (session?.user?.role === "RH") return session.user;
  if (!session?.user) redirect("/entrar");
  if (
    allowed
      ? !allowed.includes(session.user.role)
      : ["VISTORIADOR", "GESTOR_CONTRATOS"].includes(session.user.role)
  )
    redirect("/acesso-negado");
  return session.user;
}
