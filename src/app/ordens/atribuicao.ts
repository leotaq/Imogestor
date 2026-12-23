"use server";

import { requireUser } from "@/lib/access";
import { assignOrder, assignmentInput, assignmentVersion } from "@/lib/assignments";
import { getDatabase } from "@/lib/db";
import { assignmentRoles } from "@/lib/roles";
import { actionError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";

export async function changeManager(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const actor = await requireUser(assignmentRoles);
  const input = assignmentInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Selecione o gestor e informe uma justificativa de até 500 caracteres." };
  try {
    await getDatabase().$transaction(tx => assignOrder(tx, actor, input.data));
    refreshTicket(input.data.id);
    return { success: input.data.intent === "claim" ? "Ordem assumida." : "Responsabilidade transferida." };
  } catch (error) { return actionError(error); }
}

export async function acknowledgeTransfer(form: FormData) {
  const actor = await requireUser(["GESTOR_PATRIMONIAL"]);
  const input = assignmentVersion.safeParse(Object.fromEntries(form));
  if (!input.success) return;
  const { id, revision } = input.data;
  await getDatabase().ticketAssignment.updateMany({
    where: { ticketId: id, managerId: actor.id, revision, unread: true, ticket: { deletedAt: null } },
    data: { unread: false },
  });
  refreshTicket(id);
}
