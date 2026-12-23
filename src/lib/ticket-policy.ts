import type { Session } from "next-auth";
import type { Prisma } from "@/generated/prisma/client";
import type { MediaStage, TicketStatus } from "@/generated/prisma/enums";
import { internalRoles, managementRoles } from "@/lib/roles";
import { closedStatuses, nextStatus } from "@/lib/tickets";

export type Actor = Session["user"];

export const openQuoteInvitation = {
  deletedAt: null,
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

export function ticketScope(user: Actor, mine = false): Prisma.TicketWhereInput {
  return { deletedAt: null, ...visibility(user, mine) };
}

function visibility(user: Actor, mine: boolean): Prisma.TicketWhereInput {
  if (user.role === "RH" || user.role === "VISTORIADOR" || user.role === "GESTOR_CONTRATOS") return { id: { in: [] } };
  if (internalRoles.includes(user.role)) return mine ? { requesterId: user.id } : {};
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
  if (user.role === "ATENDENTE") return { stage: { not: "ORCAMENTO" } };
  return user.role === "PRESTADOR"
    ? { OR: [{ stage: "ABERTURA" }, { ticket: assignedProviderOrders(user.id) }] }
    : {};
}

type OrderAccess = { status: TicketStatus; requesterId: string | null; assignedProviderId: string | null };

export function attachmentStagesFor(user: Actor, ticket: OrderAccess): MediaStage[] {
  if (closedStatuses.includes(ticket.status)) return [];
  const stages: MediaStage[] = [];
  const staff = managesTickets(user);
  if (staff || ticket.requesterId === user.id) stages.push("ABERTURA");
  if (ticket.status === "EM_EXECUCAO" && (staff || user.role === "PRESTADOR" && ticket.assignedProviderId === user.id)) {
    stages.push("EXECUCAO_ANTES", "EXECUCAO_DEPOIS");
  }
  return stages;
}

export function canReadReport(user: Actor) {
  return user.role !== "RH" && user.role !== "PRESTADOR" && user.role !== "ATENDENTE" && user.role !== "VISTORIADOR" && user.role !== "GESTOR_CONTRATOS";
}

export function ticketLogScope(user: Actor): Prisma.TicketLogWhereInput {
  if (managesTickets(user)) return {};
  if (user.role === "ATENDENTE") return {
    isInternal: false,
    action: { in: [
      "Chamado aberto", "Chamado aberto pelo formulário público", "Triagem atualizada", "Status atualizado",
      "Anexos adicionados", "Serviço validado", "Chamado cancelado",
    ] },
  };
  if (user.role !== "PRESTADOR") return { isInternal: false };
  return {
    isInternal: false,
    OR: [
      { action: { in: [
        "Chamado aberto", "Chamado aberto pelo formulário público", "Status atualizado",
        "Anexos adicionados", "Serviço validado", "Chamado cancelado",
      ] } },
      { action: { in: ["Garantia acionada","Visita em garantia agendada","Reparo em garantia validado","Pagamento confirmado", "Pagamento voltou a pendente"] }, ticket: assignedProviderOrders(user.id) },
      { action: "Atualização registrada", userId: user.id },
    ],
  };
}

export function transitionChoices(user: Actor, ticket: OrderAccess): TicketStatus[] {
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
