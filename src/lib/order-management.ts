import { isExecutive } from "./roles";
import { serviceHours } from "@/lib/sla";
import { randomUUID } from "node:crypto";
import { reviewScope } from "./messages";
import { warrantyClaims } from "@/lib/warranty";
import { internalOrders } from "./internal-orders";
import { checkRepair } from "@/lib/owner-repair";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { contactInput, resolveContact } from "@/lib/contacts";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { managesTickets, type Actor } from "@/lib/ticket-policy";

import { createTicketSchema, ticketId } from "@/lib/ticket-validation";
import { lockTicket, lockedTicket, OperationError } from "@/lib/ticket-write";

const target = { id: ticketId, version: z.iso.datetime() };
export const restoreTarget = z.object(target);

export async function restoreOrder(tx: Prisma.TransactionClient, user: Actor, input: z.infer<typeof restoreTarget>) {
  if (!isExecutive(user.role)) throw new OperationError("Apenas administradores podem restaurar ordens.");
  const { id, version } = input;
  await lockTicket(tx, id);
  const order = await tx.ticket.findFirst({
    where: { id, deletedAt: { not: null }, updatedAt: new Date(version) },
    select: { protocol: true, status: true },
  });
  if (!order) throw new OperationError("A ordem mudou ou já foi restaurada. Atualize a lixeira.");
  const invitations=await tx.quoteInvite.findMany({where:{ticketId:id},select:{invitationId:true}});
  for (const invitation of invitations) {
    await tx.quoteInvite.update({where:invitation,data:{invitationId:randomUUID()}});
  }
  const [settings]=await tx.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."NoticeSettings"') IS NOT NULL AS ready`;
  if(settings.ready && order.status!=="CANCELADO"){
    const scope=reviewScope(id),config={revision:randomUUID()};
    await tx.noticeSettings.upsert({where:{scope},create:{scope,config},update:{config}});
  }
  await tx.ticket.update({ where: { id }, data: {
    deletedAt: null,
    logs: { create: { userId: user.id, actorRole: user.role, isInternal: true, action: "Ordem restaurada",
      details: order.protocol + (order.status === "AGUARDANDO_APROVACAO" ? " · Gere um novo link de aprovação." : "") } },
  } });
}

export const orderChange = z.discriminatedUnion("intent", [
  z.object({ ...target, intent: z.literal("delete") }),
  createTicketSchema.pick({ category: true, urgency: true, description: true }).extend({
    ...target, intent: z.literal("edit"),
    propertyId: z.uuid().optional(),
    contact: contactInput.optional(),
  }),
]);

export async function changeOrder(tx: Prisma.TransactionClient, user: Actor, change: z.infer<typeof orderChange>) {
  if (!managesTickets(user) || (change.intent === "delete" && !isExecutive(user.role))) {
    throw new OperationError("Você não tem permissão para esta operação.");
  }
  const { id } = change;
  const current = await lockedTicket(tx, user, id);
  await checkRepair(tx, id, true);
  if (current.updatedAt.toISOString() !== change.version) {
    throw new OperationError("A ordem mudou. Atualize a página e confira os dados.");
  }
  if (change.intent === "delete") {
    await tx.ticket.update({ where: { id }, data: {
      deletedAt: new Date(), approvalToken: null, approvalExpiresAt: null,
      logs: { create: { userId: user.id, actorRole: user.role, isInternal: true, action: "Ordem excluída", details: current.protocol } },
    } });
    return;
  }

  const { category, urgency, description, propertyId, contact } = change;
  if ((category!==current.category || propertyId && propertyId!==current.sourcePropertyId) && (await warrantyClaims([id],tx)).has(id))
    throw new OperationError("Mantenha o imóvel e a categoria da garantia.");
  const changes: string[] = [];
  const data: Prisma.TicketUncheckedUpdateInput = { category, urgency, description };
  if (category !== current.category) changes.push("categoria");
  if (description !== current.description) changes.push("descrição");
  if (urgency !== current.urgency) {
    changes.push("urgência e prazo");
    data.slaDeadline = new Date(current.createdAt.getTime() + (await serviceHours(tx))[urgency] * 3_600_000);
  }
  if (propertyId && propertyId !== current.sourcePropertyId) {
    if (!(await getNovabaseProperties([propertyId], tx)).length) throw new OperationError("Imóvel indisponível.");
    changes.push("imóvel");
    data.propertyId = null;
    data.sourcePropertyId = propertyId;
  }
  if (contact) {
    if ((await internalOrders([id],tx)).has(id)) throw new OperationError("Use os participantes da ordem interna.");
    const person = await resolveContact(tx, contact);
    changes.push("contato");
    Object.assign(data, { contactId: person.id, requesterName: person.name, requesterType: person.kind, requesterContact: person.phone });
  }
  if (!changes.length) return;
  data.logs = { create: { userId: user.id, actorRole: user.role, isInternal: true, action: "Ordem editada", details: "Campos alterados — " + changes.join(", ") } };
  await tx.ticket.update({ where: { id }, data });
}
