import type { Session } from "next-auth";
import type { Prisma } from "@/generated/prisma/client";
import type { TicketStatus } from "@/generated/prisma/enums";
import { managementRoles } from "@/lib/roles";
import { closedStatuses, nextStatus } from "@/lib/tickets";

export type Actor = Session["user"];

export const openQuoteInvitation = {
  status: "EM_COTACAO",
  quotes: { none: { status: { in: ["ENVIADO_PROPRIETARIO", "APROVADO"] } } },
} satisfies Prisma.TicketWhereInput;

export const providerKanbanStatuses: TicketStatus[] = [
  "EM_COTACAO", "AGUARDANDO_APROVACAO", "APROVADO_AGENDAMENTO",
  "EM_EXECUCAO", "CONCLUIDO_VALIDACAO", "FINALIZADO",
];

export function ticketStatusFilter(user: Actor, status: TicketStatus): Prisma.TicketWhereInput {
  if (user.role !== "PRESTADOR") return { status };
  if (status === "EM_COTACAO") return {
    status,
    quoteInvites: { some: { providerId: user.id } },
    quotes: { none: { providerId: user.id, status: { in: ["PENDENTE", "ENVIADO_PROPRIETARIO"] } } },
  };
  if (status === "AGUARDANDO_APROVACAO") return {
    OR: [
      { status: "EM_COTACAO", quotes: { some: { providerId: user.id, status: "PENDENTE" } } },
      { status, quotes: { some: { providerId: user.id, status: "ENVIADO_PROPRIETARIO" } } },
    ],
  };
  return { status };
}

function assignedProviderOrders(providerId: string): Prisma.TicketWhereInput {
  return {
    assignedProviderId: providerId,
    OR: [
      { status: { in: ["APROVADO_AGENDAMENTO", "EM_EXECUCAO", "CONCLUIDO_VALIDACAO", "FINALIZADO"] } },
      { status: "CANCELADO", quotes: { some: { status: "APROVADO", providerId } } },
    ],
  };
}

export function managesTickets(user: Actor) {
  return managementRoles.includes(user.role);
}

export function ticketScope(user: Actor): Prisma.TicketWhereInput {
  if (managesTickets(user)) return {};
  if (user.role === "PROPRIETARIO") return { property: { ownerId: user.id } };
  if (user.role === "PRESTADOR") return {
    OR: [
      assignedProviderOrders(user.id),
      { ...openQuoteInvitation, quoteInvites: { some: { providerId: user.id } } },
      { status: "AGUARDANDO_APROVACAO", quotes: { some: { providerId: user.id, status: "ENVIADO_PROPRIETARIO" } } },
    ],
  };
  return { requesterId: user.id };
}

export function ticketMediaScope(user: Actor): Prisma.TicketMediaWhereInput {
  return user.role === "PRESTADOR"
    ? { OR: [{ stage: "ABERTURA" }, { ticket: assignedProviderOrders(user.id) }] }
    : {};
}

export function ticketLogScope(user: Actor): Prisma.TicketLogWhereInput {
  if (managesTickets(user)) return {};
  if (user.role !== "PRESTADOR") return { isInternal: false };
  return {
    isInternal: false,
    OR: [
      { action: { in: [
        "Chamado aberto", "Chamado aberto pelo formulário público", "Status atualizado",
        "Anexos adicionados", "Serviço validado", "Chamado cancelado",
      ] } },
      { action: { in: ["Pagamento confirmado", "Pagamento voltou a pendente"] }, ticket: assignedProviderOrders(user.id) },
      { action: "Atualização registrada", userId: user.id },
    ],
  };
}

export function transitionChoices(user: Actor, ticket: {
  status: TicketStatus;
  requesterId: string | null;
  assignedProviderId: string | null;
}): TicketStatus[] {
  const next = nextStatus[ticket.status];
  if (!next || closedStatuses.includes(ticket.status)) return [];

  if (managesTickets(user)) {
    if (ticket.status === "EM_COTACAO" || ticket.status === "AGUARDANDO_APROVACAO") return ["CANCELADO"] satisfies TicketStatus[];
    if (next === "FINALIZADO") return ["CANCELADO"] satisfies TicketStatus[];
    return [next, "CANCELADO"] satisfies TicketStatus[];
  }
  if (user.role === "PRESTADOR" && ticket.assignedProviderId === user.id && next === "CONCLUIDO_VALIDACAO") {
    return [next];
  }
  return [];
}
