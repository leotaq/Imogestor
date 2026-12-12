import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/lib/db";
import { type Actor, ticketScope, ticketStatusFilter, managesTickets, ticketLogScope, ticketMediaScope } from "@/lib/ticket-policy";
import { closedStatuses, saoPauloParts } from "@/lib/tickets";
import type { ticketFilters } from "@/lib/ticket-validation";
import type { z } from "zod";
import { accountIdentity, getAccountNames, getNovabaseProperties, searchNovabaseProperties, type NovabaseProperty } from "@/lib/novabase-catalog";

export const ticketSummary = {
  id: true, protocol: true, status: true, category: true, urgency: true,
  description: true, slaDeadline: true, createdAt: true,
  scheduledStartAt: true, scheduledEndAt: true,
  sourcePropertyId: true,
  property: { select: { title: true, code: true } },
} satisfies Prisma.TicketSelect;

type TicketRow = Prisma.TicketGetPayload<{ select: typeof ticketSummary }>;
export type TicketSummary = Omit<TicketRow, "sourcePropertyId" | "property"> & {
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
  return tickets.map(({ sourcePropertyId, property, ...ticket }) => ({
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
    AND: [ticketScope(user, filters.escopo === "minhas"), ...(status ? [ticketStatusFilter(user, status)] : []), ...(q ? [{ OR: [
      { protocol: contains }, { description: contains }, { property: { title: contains } },
      { property: { code: contains } },
      { sourcePropertyId: { in: propertyIds } },
    ] }] : [])],
  };
}

const openTickets = { notIn: closedStatuses };

export async function getDashboard() {
  const db = getDatabase();
  const now = new Date();
  const { year, month } = saoPauloParts(now);
  const monthStart = new Date(Date.UTC(year, month - 1, 1, 3));
  const monthEnd = new Date(Date.UTC(year, month, 1, 3));

  const [open, overdue, awaiting, spent, pending, distribution] = await Promise.all([
    db.ticket.count({ where: { status: openTickets } }),
    db.ticket.count({ where: { status: openTickets, slaDeadline: { lt: now } } }),
    db.ticket.count({ where: { status: "AGUARDANDO_APROVACAO" } }),
    db.quote.aggregate({
      where: { status: "APROVADO", approvedAt: { gte: monthStart, lt: monthEnd }, ticket: { status: { not: "CANCELADO" } } },
      _sum: { totalCost: true },
    }),
    db.ticket.findMany({
      where: { status: openTickets },
      select: ticketSummary,
      orderBy: [{ slaDeadline: "asc" }, { protocol: "asc" }],
      take: 6,
    }),
    db.ticket.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return { open, overdue, awaiting, spent: Number(spent._sum.totalCost ?? 0), pending: await hydrateTickets(pending), distribution, now: now.getTime() };
}

export async function getTicket(user: Actor, id: string) {
  const ticket = await getDatabase().ticket.findFirst({
    where: { ...ticketScope(user), id },
    select: {
      ...ticketSummary,
      assignedProvider: { select: accountIdentity },
      assignedProviderId: true, requesterId: true, requesterName: true, responsibility: true,
      requesterType: true,
      scheduledAt: true, scheduledStartAt: true, scheduledEndAt: true,
      paymentPayer: true, paymentDocument: true, paymentPaidAt: true, finalizedAt: true,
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
      : visibleRequester ? nameOf(visibleRequester) : { name: "Solicitante não identificado" },
    assignedProvider: visibleProvider ? nameOf(visibleProvider) : null,
    logs: logs.map(({ user, ...log }) => ({ ...log, user: user ? nameOf(user) : null })),
  };
}
