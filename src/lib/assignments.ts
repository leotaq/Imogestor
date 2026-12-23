import { isExecutive } from "./roles";
import { roleScope } from "@/lib/roles";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "./db";
import { getAccountNames, getNovabasePeople } from "./novabase-catalog";
import { assignmentRoles } from "./roles";
import type { Actor } from "./ticket-policy";
import { ticketId } from "./ticket-validation";
import { lockedTicket, OperationError } from "./ticket-write";
import { closedStatuses } from "./tickets";

export const assignmentVersion = z.object({ id: ticketId, revision: z.uuid() });
export const assignmentInput = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("claim"), id: ticketId }),
  assignmentVersion.extend({ intent: z.literal("transfer"),
    managerId: ticketId, reason: z.string().trim().min(1).max(500) }),
]);

// Older databases keep serving the existing orders until the migration is applied.
export async function assignmentsReady(user: Actor) {
  if (!assignmentRoles.includes(user.role)) return false;
  const [row] = await getDatabase().$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('novo_gestor."TicketAssignment"') IS NOT NULL AS ready`;
  return row.ready;
}

export async function activeManagers(db: Prisma.TransactionClient, ids?: string[]) {
  const accounts = await db.user.findMany({
    where: { ...roleScope(["GESTOR_PATRIMONIAL"]), active: true, id: ids ? { in: ids } : undefined },
    select: { id: true, name: true, sourcePersonId: true },
  });
  const people = await getNovabasePeople(accounts.flatMap(a => a.sourcePersonId ? [a.sourcePersonId] : []), db);
  const names = new Map(people.filter(p => p.active).map(p => [p.id, p.name]));
  return accounts.flatMap(a => {
    const name = a.sourcePersonId ? names.get(a.sourcePersonId) : a.name;
    return name ? [{ id: a.id, name }] : [];
  }).sort((a,b) => a.name.localeCompare(b.name, "pt-BR"));
}

export async function managerLabels(ids: string[]) {
  const rows = await getDatabase().ticketAssignment.findMany({
    where: { ticketId: { in: ids } },
    select: { ticketId: true, managerId:true, manager: { select: { name: true, sourcePersonId: true } } },
  });
  const nameOf = await getAccountNames(rows.map(r => r.manager));
  return new Map(rows.map(r => [r.ticketId, {id:r.managerId,name:nameOf(r.manager).name}]));
}

export async function assignOrder(tx: Prisma.TransactionClient, actor: Actor, input: z.infer<typeof assignmentInput>) {
  if (!assignmentRoles.includes(actor.role)) throw new OperationError("Acesso restrito à gestão patrimonial.");
  const ticket = await lockedTicket(tx, actor, input.id);
  if (closedStatuses.includes(ticket.status)) throw new OperationError("A ordem está encerrada.");
  const ticketId = ticket.id;
  const current = await tx.ticketAssignment.findUnique({
    where: { ticketId }, include: { manager: { select: { name: true } } },
  });
  const transfer = input.intent === "transfer";
  if (transfer ? current?.revision !== input.revision : !!current) {
    throw new OperationError("O responsável mudou. Atualize a ordem antes de continuar.");
  }
  if (!isExecutive(actor.role) && current && current.managerId !== actor.id) {
    throw new OperationError("Apenas o responsável ou um administrador pode transferir a ordem.");
  }
  const managerId = transfer ? input.managerId : actor.id;
  if (current?.managerId === managerId) throw new OperationError("Selecione outro gestor.");
  const managers = await activeManagers(tx, [managerId, actor.id, ...(current ? [current.managerId] : [])]);
  const next = !transfer && isExecutive(actor.role) ? { name: actor.name || "Administrador" } : managers.find(m => m.id === managerId);
  if (!next || (!isExecutive(actor.role) && !managers.some(m => m.id === actor.id))) {
    throw new OperationError("Selecione um gestor patrimonial ativo.");
  }
  const data = { managerId, revision: randomUUID(), unread: transfer };
  await tx.ticketAssignment.upsert({ where: { ticketId }, create: { ticketId, ...data }, update: data });
  const previous = managers.find(m => m.id === current?.managerId)?.name ?? current?.manager.name;
  await tx.ticketLog.create({ data: {
    ticketId, userId: actor.id, actorRole: actor.role, isInternal: true,
    action: transfer ? "Responsabilidade transferida" : "Ordem assumida",
    details: transfer ? previous + " → " + next.name + "\nJustificativa: " + input.reason : next.name,
  } });
}
