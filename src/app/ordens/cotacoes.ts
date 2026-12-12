"use server";

import { randomBytes } from "node:crypto";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { getNovabasePerson } from "@/lib/novabase-catalog";
import { inviteSchema, publishQuoteSchema, quoteSchema } from "@/lib/quote-validation";
import { tokenHash } from "@/lib/approval";
import { openQuoteInvitation } from "@/lib/ticket-policy";
import { actionError, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";

type QuoteFeedback = ActionFeedback & { link?: string; expires?: string };

export async function inviteProvider(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(managementRoles);
  const parsed = inviteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Selecione um prestador para convidar." };
  const { id, provider } = parsed.data;

  try {
    const created = await getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id);
      const open = await tx.ticket.findFirst({ where: { id: ticket.id, ...openQuoteInvitation }, select: { id: true } });
      if (!open) throw new OperationError("Convites só podem ser gerados enquanto a cotação estiver aberta.");
      const account = await tx.user.findFirst({
        where: { id: provider, role: "PRESTADOR", active: true },
        select: { name: true, sourcePersonId: true },
      });
      const person = account?.sourcePersonId ? await getNovabasePerson(account.sourcePersonId, tx) : null;
      if (!account || account.sourcePersonId && !person?.active) throw new OperationError("Selecione um prestador ativo.");
      const invitation = await tx.quoteInvite.createMany({ data: { ticketId: id, providerId: provider }, skipDuplicates: true });
      if (invitation.count) await tx.ticketLog.create({
        data: { ticketId: id, userId: user.id, action: "Prestador convidado para cotação", details: person?.name ?? account.name, isInternal: true },
      });
      return invitation.count > 0;
    });
    refreshTicket(id);
    return { success: created ? "Convite gerado. Use o link na lista abaixo." : "O prestador já tem um convite para esta ordem." };
  } catch (error) {
    return actionError(error);
  }
}

export async function submitQuote(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(["PRESTADOR"]);
  const parsed = quoteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Confira os valores, o prazo, a garantia e a descrição do serviço." };
  const { id, labor, material, estimatedDays, warrantyDays, description } = parsed.data;

  try {
    await getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id);
      if (ticket.status !== "EM_COTACAO") throw new OperationError("O prazo para enviar orçamento nesta ordem encerrou.");
      const pending = await tx.quote.findFirst({
        where: { ticketId: id, providerId: user.id, status: "PENDENTE" }, select: { id: true },
      });
      const fields = {
        laborCost: labor, materialCost: material, totalCost: labor.plus(material), estimatedDays, warrantyDays, description,
      };
      if (pending) await tx.quote.update({ where: { id: pending.id }, data: fields });
      else await tx.quote.create({ data: { ...fields, ticketId: id, providerId: user.id } });
      await tx.ticketLog.create({
        data: { ticketId: id, userId: user.id, action: pending ? "Orçamento revisado" : "Orçamento recebido",
          details: "Orçamento disponível para análise da gestão.", isInternal: true },
      });
    });
    refreshTicket(id);
    return { success: "Orçamento enviado à gestão." };
  } catch (error) {
    return actionError(error);
  }
}

export async function publishQuotes(_: QuoteFeedback, form: FormData): Promise<QuoteFeedback> {
  const user = await requireUser(managementRoles);
  const parsed = publishQuoteSchema.safeParse({
    id: form.get("id"), recipient: form.get("recipient"), quotes: [...new Set(form.getAll("quotes"))],
  });
  if (!parsed.success) return { error: "Confirme o nome do proprietário e selecione ao menos um orçamento." };
  const { id, recipient, quotes } = parsed.data;

  try {
    const origin = new URL(process.env.PUBLIC_APP_URL || process.env.AUTH_URL || "");
    if (!["http:", "https:"].includes(origin.protocol)) throw new Error("URL pública do aplicativo inválida.");
    const token = randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + 7 * 86_400_000);
    const link = new URL(`/aprovar/${token}`, origin).href;

    await getDatabase().$transaction(async (tx) => {
      const ticket = await lockedTicket(tx, user, id);
      if (ticket.status !== "EM_COTACAO" && ticket.status !== "AGUARDANDO_APROVACAO") {
        throw new OperationError("Esta ordem está fora da etapa de cotação.");
      }
      const count = await tx.quote.count({
        where: { ticketId: id, id: { in: quotes }, status: { in: ["PENDENTE", "ENVIADO_PROPRIETARIO"] } },
      });
      if (count !== quotes.length) throw new OperationError("Um dos orçamentos não está mais disponível. Atualize a página.");
      await tx.quote.updateMany({
        where: { ticketId: id, id: { notIn: quotes }, status: "ENVIADO_PROPRIETARIO" }, data: { status: "PENDENTE" },
      });
      await tx.quote.updateMany({ where: { ticketId: id, id: { in: quotes } }, data: { status: "ENVIADO_PROPRIETARIO" } });
      await tx.ticket.update({
        where: { id }, data: { status: "AGUARDANDO_APROVACAO", approvalToken: tokenHash(token),
          approvalExpiresAt: expires, approvalRecipient: recipient },
      });
      await tx.ticketLog.create({
        data: { ticketId: id, userId: user.id, action: "Link de aprovação emitido",
          details: `${quotes.length} orçamento(s) disponibilizado(s) para ${recipient}.`, isInternal: true },
      });
    });
    refreshTicket(id);
    return { success: "Link pronto para compartilhar.", link, expires: expires.toISOString() };
  } catch (error) {
    return actionError(error);
  }
}
