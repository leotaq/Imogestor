"use server";

import { executives } from "@/lib/roles";
import { roleScope } from "@/lib/roles";

import { serviceHours } from "@/lib/sla";
import { statusLabel } from "@/lib/tickets";
import { warrantyClaims } from "@/lib/warranty";
import { requireIntakeManager } from "@/lib/internal-orders";
import { checkRepair } from "@/lib/owner-repair";
import { revalidatePath } from "next/cache";
import { orderChange, changeOrder } from "@/lib/order-management";
import { resolveContact } from "@/lib/contacts";
import { redirect } from "next/navigation";
import { getDatabase } from "@/lib/db";
import { canReversePayment } from "@/lib/payment-permissions";
import { requireUser } from "@/lib/access";
import { attachmentStagesFor, managesTickets, transitionChoices } from "@/lib/ticket-policy";
import { internalRoles, managementRoles } from "@/lib/roles";
import { closedStatuses, mediaStages, responsibilities } from "@/lib/tickets";
import { auditSchema, createTicketSchema, ticketId, transitionSchema, triageSchema, uploadStage } from "@/lib/ticket-validation";
import { getNovabasePerson, getNovabaseProperties, propertySearchLimit, searchNovabaseProperties } from "@/lib/novabase-catalog";
import { z } from "zod";

import { actionError, lockedTicket, nextProtocol, OperationError, refreshTicket, saveMedia, type ActionFeedback } from "@/lib/ticket-write";

export async function findProperties(term: string) {
  await requireUser(internalRoles);
  const search = z.string().trim().max(120).parse(term);
  const rows = await searchNovabaseProperties(search, propertySearchLimit + 1);
  return { rows: rows.slice(0, propertySearchLimit), more: rows.length > propertySearchLimit };
}

export async function createTicket(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(internalRoles);
  const result = createTicketSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { error: "Confira o imóvel, a categoria, a urgência e a descrição (15 a 4000 caracteres)." };
  const sourceId = z.uuid().safeParse(result.data.propertyId);
  if (!sourceId.success) return { error: "O imóvel selecionado está indisponível." };

  let id: string;
  try {
    const db = getDatabase();
    id = await saveMedia(form, (files) => db.$transaction(async (tx) => {
      const { category, urgency, description, requesterType, requesterName, requesterContact } = result.data;
      const [property] = await getNovabaseProperties([sourceId.data], tx);
      if (!property) throw new OperationError("O imóvel selecionado está indisponível.");

      const now = new Date();
      const contact = await resolveContact(tx, {
        name: requesterName, phone: requesterContact, kind: requesterType,
      }, result.data.contactId);
      const protocol = await nextProtocol(tx, now);
      const ticket = await tx.ticket.create({
        data: {
          category, urgency, description, protocol, requesterId: user.id, sourcePropertyId: property.id,
          contactId: contact.id, requesterType: contact.kind, requesterName: contact.name, requesterContact: contact.phone,
          slaDeadline: new Date(now.getTime() + (await serviceHours(tx))[urgency] * 3_600_000),
          media: { create: files.map((file) => ({ ...file, stage: "ABERTURA", uploadedById: user.id })) },
          logs: { create: { userId: user.id, actorRole: user.role, action: "Chamado aberto", details: description } },
        },
        select: { id: true },
      });
      return ticket.id;
    }));
  } catch (error) {
    return actionError(error);
  }

  revalidatePath("/pessoas");
  refreshTicket(id);
  redirect(`/ordens/${id}`);
}

export async function transitionTicket(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser();
  const result = transitionSchema.safeParse({
    id: form.get("id"), from: form.get("from"), to: form.get("to"), reason: form.get("reason") ?? "",
  });
  if (!result.success) return { error: "Confira o status selecionado e a justificativa." };
  const { id, from, to, reason } = result.data;

  try {
    await getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id);
      await checkRepair(tx, id);
      if (ticket.status==="NOVO_CHAMADO") await requireIntakeManager(tx,id,user.id);
      const claim=(await warrantyClaims([id],tx)).get(id);
      if (claim && !(user.role==="PRESTADOR" && to==="CONCLUIDO_VALIDACAO") &&
          (user.role!=="GESTOR_PATRIMONIAL" || (await tx.ticketAssignment.findUnique({where:{ticketId:id}}))?.managerId!==user.id))
        throw new OperationError("A garantia está com o gestor patrimonial responsável.");
      if (ticket.status !== from) throw new OperationError("O status mudou. Atualize a página e tente novamente.");
      if (to === "FINALIZADO") throw new OperationError("A ordem só é finalizada quando o pagamento é confirmado.");
      if (!transitionChoices(user, ticket).includes(to)) throw new OperationError("Essa mudança de status está indisponível.");
      if (to === "CANCELADO" && !reason) throw new OperationError("Informe o motivo do cancelamento.");
      if (to === "EM_COTACAO" && !ticket.responsibility) throw new OperationError("Defina a responsabilidade na triagem.");
      if (to === "EM_EXECUCAO" && (!ticket.scheduledStartAt || !ticket.scheduledEndAt || !ticket.assignedProviderId)) {
        throw new OperationError("Informe o prestador e o período de execução antes de iniciar o serviço.");
      }
      if (to === "CONCLUIDO_VALIDACAO") {
        const media = await tx.ticketMedia.groupBy({
          by: ["stage"],
          where: { ticketId: id, fileType: "IMAGE", stage: { in: ["EXECUCAO_ANTES", "EXECUCAO_DEPOIS"] } },
        });
        if (media.length !== 2) throw new OperationError("Adicione uma foto de antes e outra de depois da execução.");
      }
      await tx.ticket.update({ where: { id }, data: { status: to, ...(to === "CANCELADO" ? { approvalToken: null, approvalExpiresAt: null } : {}) } });
      await tx.ticketLog.create({
        data: {
          ticketId: id, userId: user.id, actorRole: user.role, action: to === "CANCELADO" ? "Chamado cancelado" : "Status atualizado",
          details: `${statusLabel({status:from,covered:!!claim,paid:false,ownerCompleted:false})} → ${statusLabel({status:to,covered:!!claim,paid:false,ownerCompleted:false})}${reason ? ` · ${reason}` : ""}`,
        },
      });
    });
    refreshTicket(id);
    return { success: "Status atualizado." };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateTriage(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(managementRoles);
  const result = triageSchema.safeParse(Object.fromEntries(form));
  if (!result.success) return { error: "Confira a responsabilidade e o prestador." };
  const { id, responsibility, providerId } = result.data;

  try {
    await getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id);
      await checkRepair(tx, id, true);
      if ((await warrantyClaims([id],tx)).has(id)) throw new OperationError("A garantia mantém o prestador original.");
      if (ticket.status==="NOVO_CHAMADO") await requireIntakeManager(tx,id,user.id);
      if (closedStatuses.includes(ticket.status)) throw new OperationError("A ordem está encerrada.");
      const provider = providerId ? await tx.user.findFirst({
        where: { id: providerId, ...roleScope(["PRESTADOR"]), active: true },
        select: { id: true, name: true, sourcePersonId: true },
      }) : null;
      const person = provider?.sourcePersonId ? await getNovabasePerson(provider.sourcePersonId, tx) : null;
      if (providerId && (!provider || provider.sourcePersonId && !person?.active) && providerId !== ticket.assignedProviderId) {
        throw new OperationError("Selecione um prestador ativo.");
      }
      const approved = await tx.quote.findFirst({ where: { ticketId: id, status: "APROVADO" }, select: { providerId: true } });
      if (approved && providerId !== approved.providerId) throw new OperationError("Mantenha o prestador do orçamento aprovado.");
      if (["EM_EXECUCAO", "CONCLUIDO_VALIDACAO"].includes(ticket.status) && !providerId) {
        throw new OperationError("Mantenha o prestador atribuído durante a execução.");
      }
      if (ticket.responsibility === responsibility && (ticket.assignedProviderId ?? "") === providerId) return;

      await tx.ticket.update({ where: { id }, data: { responsibility, assignedProviderId: providerId || null } });
      await tx.ticketLog.create({
        data: {
          ticketId: id, userId: user.id, actorRole: user.role, action: "Triagem atualizada", isInternal: false,
          details: `Responsabilidade: ${responsibilities[responsibility]}. Prestador: ${person?.name ?? provider?.name ?? (providerId ? "inalterado" : "a definir")}.`,
        },
      });
    });
    refreshTicket(id);
    return { success: "Triagem salva." };
  } catch (error) {
    return actionError(error);
  }
}

export async function markTicketPayment(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(["SOLICITANTE", "PRESTADOR", ...executives, "GESTOR_PATRIMONIAL"]);
  const parsed = z.object({ id: ticketId, paid: z.enum(["true", "false"]) }).safeParse({
    id: form.get("id"), paid: form.get("paid"),
  });
  if (!parsed.success) return { error: "Confira a ordem e o status do pagamento." };
  const { id, paid: value } = parsed.data;
  const paid = value === "true";

  try {
    await getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id);
      await checkRepair(tx, id);
      if ((await warrantyClaims([id],tx)).has(id)) throw new OperationError("Reparos em garantia não geram pagamento.");
      const allowed = (user.role === "SOLICITANTE" && ticket.requesterId === user.id) ||
        (user.role === "PRESTADOR" && ticket.assignedProviderId === user.id);
      if (paid && !allowed) throw new OperationError("Somente o inquilino ou o prestador atribuído podem confirmar o pagamento.");
      if (!paid) {
        const assignment = await tx.ticketAssignment.findUnique({ where: { ticketId: id } });
        if (!canReversePayment(user, assignment?.managerId)) {
          throw new OperationError("Somente o administrador ou o gestor patrimonial responsável podem reverter o pagamento.");
        }
      }
      if (ticket.status !== "CONCLUIDO_VALIDACAO" && ticket.status !== "FINALIZADO") {
        throw new OperationError("O pagamento só pode ser atualizado depois do término do serviço.");
      }

      const now = new Date();
      if (paid) {
        if (ticket.paymentPaidAt && ticket.status === "FINALIZADO") return;
        await tx.ticket.update({ where: { id }, data: {
          paymentPaidAt: now, finalizedAt: now, status: "FINALIZADO",
        } });
      } else {
        if (!ticket.paymentPaidAt && ticket.status !== "FINALIZADO") return;
        await tx.ticket.update({ where: { id }, data: {
          paymentPaidAt: null, finalizedAt: null, status: "CONCLUIDO_VALIDACAO",
        } });
      }
      await tx.ticketLog.create({
        data: {
          ticketId: id, userId: user.id, actorRole: user.role,
          action: paid ? "Pagamento confirmado" : "Pagamento voltou a pendente",
          details: paid ? "O pagamento do serviço foi confirmado." : "O pagamento do serviço foi marcado como pendente.",
        },
      });
    });
    refreshTicket(id);
    return { success: paid ? "Pagamento confirmado e ordem finalizada." : "Pagamento marcado como pendente." };
  } catch (error) {
    return actionError(error);
  }
}

export async function addTicketNote(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser();
  if (user.role === "ATENDENTE") return { error: "O atendimento pode consultar a linha do tempo." };
  const result = auditSchema.safeParse({
    id: form.get("id"), body: form.get("body"), internal: form.get("internal") === "on",
  });
  if (!result.success) return { error: "Escreva uma atualização com 3 a 2000 caracteres." };

  const { id, body, internal } = result.data;
  try {
    await getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id);
      if (user.role === "PRESTADOR" && ["EM_COTACAO", "AGUARDANDO_APROVACAO"].includes(ticket.status)) {
        throw new OperationError("Nesta etapa, use o formulário de orçamento para registrar sua proposta.");
      }
      if (internal && !managesTickets(user)) throw new OperationError("Apenas a equipe de gestão pode registrar notas internas.");
      await tx.ticketLog.create({
        data: { ticketId: id, userId: user.id, actorRole: user.role, action: internal ? "Nota interna" : "Atualização registrada", details: body, isInternal: internal },
      });
    });
    refreshTicket(id);
    return { success: "Atualização registrada." };
  } catch (error) {
    return actionError(error);
  }
}

export async function addTicketMedia(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser();
  const id = ticketId.safeParse(form.get("id"));
  const stage = uploadStage.safeParse(form.get("stage"));
  if (!id.success || !stage.success) return { error: "Confira a ordem e a etapa do anexo." };

  try {
    await saveMedia(form, (media) => getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id.data);
      if (!media.length) throw new OperationError("Selecione ao menos um arquivo.");
      if (!attachmentStagesFor(user, ticket).includes(stage.data)) throw new OperationError("Essa etapa está indisponível para anexos.");

      await tx.ticketMedia.createMany({
        data: media.map((file) => ({ ...file, stage: stage.data, ticketId: id.data, uploadedById: user.id })),
      });
      await tx.ticketLog.create({
        data: {
          ticketId: id.data, userId: user.id, actorRole: user.role, action: "Anexos adicionados",
          details: `${media.length} arquivo(s) · ${mediaStages[stage.data]}`,
        },
      });
      return id.data;
    }));
    refreshTicket(id.data);
    return { success: "Anexos adicionados." };
  } catch (error) {
    return actionError(error);
  }
}

export async function manageOrder(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(managementRoles);
  const fields = Object.fromEntries(form);
  const parsed = orderChange.safeParse({
    ...fields, propertyId: fields.propertyId || undefined, contact: fields.replaceContact ? { kind: fields.kind, name: fields.name, phone: fields.phone } : undefined,
  });
  if (!parsed.success) return { error: fields.intent === "delete"
    ? "Atualize a página antes de excluir a ordem."
    : "Confira os dados do contato e a descrição de 15 a 4000 caracteres." };
  const change = parsed.data;
  try {
    await getDatabase().$transaction(tx => changeOrder(tx, user, change));
  } catch (error) {
    return actionError(error);
  }
  revalidatePath("/pessoas");
  refreshTicket(change.id);
  if (change.intent === "delete") {
    revalidatePath("/ordens/lixeira");
    redirect("/ordens");
  }
  return { success: "Alterações salvas." };
}
