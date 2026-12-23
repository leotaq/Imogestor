"use server";

import { redirect } from "next/navigation";
import { auth, unstable_update } from "@/auth";
import { invitationIdSchema } from "@/lib/invitation-path";
import { contractRoles, inspectionRoles, roleDestination, roles } from "@/lib/roles";

export async function switchRole(form: FormData) {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  const available = session.user.roles ?? [session.user.role];
  const role = roles.find(r => r === form.get("role"));
  if (!role || !available.includes(role)) redirect("/acesso-negado");
  const destination = form.get("destination");
  const invitation = invitationIdSchema.safeParse(form.get("invitation"));
  const target = destination === "convite" && role === "PRESTADOR" && invitation.success ? "/convites/"+invitation.data
    : destination === "vistorias" && inspectionRoles.includes(role) ? "/vistorias"
    : destination === "contratos" && contractRoles.includes(role) ? "/contratos"
    : destination === "manutencoes" && !["VISTORIADOR","GESTOR_CONTRATOS"].includes(role) ? "/ordens"
    : roleDestination(role);
  const updated = await unstable_update({ user: { role } });
  if (updated?.user.role !== role) redirect("/acesso-negado");
  redirect(target);
}
