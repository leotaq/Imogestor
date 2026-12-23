import { propertySearchTerm } from "./property-code";
import { warrantyClaims } from "@/lib/warranty";
import type { Prisma } from "@/generated/prisma/client";
import { assignmentRoles, internalRoles } from "@/lib/roles";
import { repairsReady } from "./owner-repair";
import { getDatabase } from "@/lib/db";
import { type Actor, ticketScope, ticketStatusFilter, managesTickets, ticketLogScope, ticketMediaScope } from "@/lib/ticket-policy";
import { closedStatuses, saoPauloParts, saoPauloDateInput, parseSaoPauloDate } from "@/lib/tickets";
import type { ticketFilters } from "@/lib/ticket-validation";
import type { z } from "zod";
import { accountIdentity, getAccountNames, getNovabaseProperties, searchNovabaseProperties, type NovabaseProperty } from "@/lib/novabase-catalog";

export const ticketSummary = {
  id: true, protocol: true, status: true, paymentPaidAt: true, category: true, urgency: true,
  description: true, slaDeadline: true, createdAt: true,
  scheduledStartAt: true, scheduledEndAt: true,
  sourcePropertyId: true,
  property: { select: { title: true, code: true } },
} satisfies Prisma.TicketSelect;

type TicketRow = Prisma.TicketGetPayload<{ select: typeof ticketSummary }>;
export type TicketSummary = { covered?:boolean; internal?:boolean; managerName?: string; warrantyPending?: boolean } & Omit<TicketRow, "sourcePropertyId" | "property" | "paymentPaidAt"> & {
  paid: boolean; ownerCompleted: boolean;
  property: { code: string; title: string };
};

function sourcePropertiesById(properties: NovabaseProperty[]) {
  return new Map(properties.map((property) => [property.id, property]));
}

function resolveProperty(property: NovabaseProperty | undefined) {
  return {
    code: property?.code ?? "Indisponível",
    title: property?.address || "Imóvel indisponível no cadastro",
    address: property?.address ?? "",
    city: property?.city ?? "",
    state: "",
  };
}

export async function hydrateTickets<T extends TicketRow>(tickets: T[]) {
  const ids = [...new Set(tickets.flatMap(({ sourcePropertyId }) => sourcePropertyId ? [sourcePropertyId] : []))];
  const properties = await getNovabaseProperties(ids);
  const source = sourcePropertiesById(properties);
  const finished = tickets.filter(t => t.status === "FINALIZADO").map(t => t.id);
  const repairs = finished.length && await repairsReady() ? await getDatabase().ownerRepair.findMany({
    where: { ticketId: { in: finished }, phase: "done" }, select: { ticketId: true },
  }) : [];
  const claims=await warrantyClaims(tickets.map(t=>t.id));
  const completed = new Set(repairs.map(r => r.ticketId));
  return tickets.map(({ sourcePropertyId, property, paymentPaidAt, ...ticket }) => ({
    covered:claims.has(ticket.id), ownerCompleted: completed.has(ticket.id), paid: !!paymentPaidAt,
    ...ticket, property: property ?? resolveProperty(sourcePropertyId ? source.get(sourcePropertyId) : undefined),
  }));
}

export function currentTicketTime() {
  return Date.now();
}

export async function buildTicketFilter(user: Actor, filters: z.infer<typeof ticketFilters>): Promise<Prisma.TicketWhereInput> {
  const { status, category, urgency, q } = filters;
  const contains = { contains: q, mode: "insensitive" as const };
  const propertyIds = q ? (await searchNovabaseProperties(q)).map(({ id }) => id) : [];

  return {
    category, urgency,
    ...(assignmentRoles.includes(user.role) && filters.gestor ? {
      assignment: filters.gestor === "sem" ? null : { managerId: user.id },
    } : {}),
    AND: [ticketScope(user, filters.escopo === "minhas"),
      ...(filters.contato && internalRoles.includes(user.role) ? [{ contactId: filters.contato }] : []),
      ...(filters.fila ? [queueConditions(new Date())[filters.fila]] : []),
      ...(filters.dia ? [createdOn(parseSaoPauloDate(filters.dia)!)] : []), ...(status ? [ticketStatusFilter(user, status)] : []), ...(q ? [{ OR: [
      { protocol: contains }, { description: contains }, { property: { title: contains } },
      { property: { code: { ...contains, contains: propertySearchTerm(q) } } },
      { sourcePropertyId: { in: propertyIds } },
    ] }] : [])],
  };
}

const day = 86_400_000;

function createdOn(start: Date) {
  return { createdAt: { gte: start, lt: new Date(start.getTime() + day) } };
}

export function queueConditions(now: Date) {
  const tomorrow = new Date(parseSaoPauloDate(saoPauloDateInput(now))!.getTime() + day);
  const open = { deletedAt: null, status: { notIn: closedStatuses } };
  return {
    abertas: open,
    atrasadas: { ...open, slaDeadline: { lt: now } },
    hoje: { ...open, slaDeadline: { gte: now, lt: tomorrow } },
    pendentes: { deletedAt: null, status: { in: ["NOVO_CHAMADO", "EM_COTACAO", "AGUARDANDO_APROVACAO", "APROVADO_AGENDAMENTO"] } },
    urgentes: { ...open, urgency: { in: ["ALTA", "EMERGENCIAL"] } },
  } satisfies Record<string, Prisma.TicketWhereInput>;
}

export async function getDashboard(user: Actor) {
  if (!internalRoles.includes(user.role)) throw new Error("Painel restrito à equipe interna.");
  const db = getDatabase();
  const now = new Date();
  const { year, month } = saoPauloParts(now);
  const monthStart = new Date(Date.UTC(year, month - 1, 1, 3));
  const monthEnd = new Date(Date.UTC(year, month, 1, 3));
  const today = parseSaoPauloDate(saoPauloDateInput(now))!;
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() - (6 - i) * day));
  const queues = queueConditions(now);
  const [overdue, due, urgent, spent, pending, distribution, entries] = await Promise.all([
    db.ticket.count({ where: queues.atrasadas }),
    db.ticket.count({ where: queues.hoje }),
    db.ticket.count({ where: queues.urgentes }),
    managesTickets(user) ? db.quote.aggregate({
      where: { status: "APROVADO", approvedAt: { gte: monthStart, lt: monthEnd }, ticket: { deletedAt: null, status: { not: "CANCELADO" } } },
      _sum: { totalCost: true },
    }) : null,
    db.ticket.findMany({
      where: queues.abertas, select: ticketSummary,
      orderBy: [{ slaDeadline: "asc" }, { protocol: "asc" }], take: 6,
    }),
    db.ticket.groupBy({ where: { deletedAt: null }, by: ["status"], _count: { _all: true } }),
    db.ticket.findMany({
      where: { deletedAt: null, createdAt: { gte: days[0], lt: new Date(today.getTime() + day) } },
      select: { createdAt: true },
    }),
  ]);
  const counts = days.map(() => 0);
  for (const { createdAt } of entries) {
    counts[Math.floor((createdAt.getTime() - days[0].getTime()) / day)]++;
  }
  const open = distribution.reduce((n, g) => n + (closedStatuses.includes(g.status) ? 0 : g._count._all), 0);
  const waiting = distribution.reduce((n, g) => n + (queues.pendentes.status.in.some(s => s === g.status) ? g._count._all : 0), 0);
  return { open, overdue, due, urgent, waiting, spent: spent ? Number(spent._sum.totalCost ?? 0) : null,
    pending: await hydrateTickets(pending), distribution, now: now.getTime(), days, counts };
}

export async function getTicket(user: Actor, id: string) {
  const ticket = await getDatabase().ticket.findFirst({
    where: { ...ticketScope(user), id },
    select: {
      ...ticketSummary, updatedAt: true,
      assignedProvider: { select: accountIdentity },
      assignedProviderId: true, requesterId: true, requesterName: true, responsibility: true,
      contactId: managesTickets(user),
      requesterType: true,
      scheduledAt: true, scheduledStartAt: true, scheduledEndAt: true,
      paymentPayer: true, paymentDocument: true, finalizedAt: true,
      requesterContact: managesTickets(user) || user.role === "ATENDENTE",
      approvalRecipient: managesTickets(user),
      property: { select: { code: true, title: true, address: true, city: true, state: true } },
      requester: { select: accountIdentity },
      media: { where: ticketMediaScope(user), orderBy: [{ stage: "asc" }, { id: "asc" }] },
      logs: {
        where: ticketLogScope(user),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: { user: { select: accountIdentity } },
      },
    },
  });
  if (!ticket) return null;
  const { property, sourcePropertyId, requester, assignedProvider, logs, requesterName, requesterType, requesterContact: selectedContact, ...details } = ticket;
  const invitedOnly = user.role === "PRESTADOR" && ["EM_COTACAO", "AGUARDANDO_APROVACAO"].includes(ticket.status);
  const approvedProviderStages = ["APROVADO_AGENDAMENTO", "EM_EXECUCAO", "CONCLUIDO_VALIDACAO", "FINALIZADO"];
  const ownIntake = user.role === "ATENDENTE" && ticket.requesterId === user.id;
  let requesterContact = managesTickets(user) || ownIntake ? selectedContact : null;
  if (user.role === "PRESTADOR" && ticket.assignedProviderId === user.id && approvedProviderStages.includes(ticket.status)) {
    const contact = await getDatabase().ticket.findUnique({ where: { id }, select: { requesterContact: true } });
    requesterContact = contact?.requesterContact ?? null;
  }
  const visibleRequester = invitedOnly ? null : requester;
  const visibleProvider = invitedOnly ? null : assignedProvider;
  const [[source], nameOf] = await Promise.all([
    getNovabaseProperties(sourcePropertyId ? [sourcePropertyId] : []),
    getAccountNames([...(visibleRequester ? [visibleRequester] : []), ...logs.flatMap(({ user }) => user ? [user] : []), ...(visibleProvider ? [visibleProvider] : [])]),
  ]);
  return {
    ...details, sourcePropertyId, property: property ?? resolveProperty(source),
    openedBy: (managesTickets(user) || user.role === "ATENDENTE") && requester ? nameOf(requester).name : null,
    requesterName: invitedOnly ? null : requesterName,
    requesterType: invitedOnly ? null : requesterType,
    requesterContact: invitedOnly ? null : requesterContact,
    requester: invitedOnly ? { name: "" } : requesterName
      ? { name: requesterName }
      : visibleRequester ? nameOf(visibleRequester) : { name: "Contato não identificado" },
    assignedProvider: visibleProvider ? nameOf(visibleProvider) : null,
    logs: logs.map(({ user, ...log }) => ({ ...log, user: user ? nameOf(user) : null })),
  };
}
