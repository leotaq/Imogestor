"use server";

import { checkRepair } from "@/lib/owner-repair";
import { approvalWhere } from "@/lib/approval";
import { getDatabase } from "@/lib/db";
import { clientIp } from "@/lib/public-request";
import { decideQuoteSchema } from "@/lib/quote-validation";
import { actionError, lockTicket, OperationError, type ActionFeedback } from "@/lib/ticket-write";
import { paymentDocuments, parseSaoPauloDate, responsibilities, shortDate } from "@/lib/tickets";

export type DecisionFeedback = ActionFeedback & { closed?: boolean };

export async function decideQuote(_: DecisionFeedback, form: FormData): Promise<DecisionFeedback> {
  const parsed = decideQuoteSchema.safeParse({
    token: form.get("token"), quote: form.get("quote"), decision: form.get("decision"),
    name: form.get("name"), reason: form.get("reason") ?? "",
    paymentPayer: form.get("paymentPayer"), paymentDocument: form.get("paymentDocument"),
    scheduledStart: form.get("scheduledStart"), scheduledEnd: form.get("scheduledEnd"),
  });
  if (!parsed.success) return { error: "Confira o nome e a proposta. Para aprovar, informe período, responsável pelo pagamento e nota ou recibo." };
  const { token, quote, decision, name, reason, paymentPayer, paymentDocument, scheduledStart, scheduledEnd } = parsed.data;
  const approved = decision === "aprovar";
  const scheduledStartAt = scheduledStart ? parseSaoPauloDate(scheduledStart) : null;
  const scheduledEndAt = scheduledEnd ? parseSaoPauloDate(scheduledEnd) : null;
  if (approved && (!paymentPayer || !paymentDocument || !scheduledStartAt || !scheduledEndAt)) {
    return { error: "Para aprovar, informe o período do serviço, quem vai pagar e se será necessária nota ou recibo." };
  }

  try {
    const ip = await clientIp();
    const closed = await getDatabase().$transaction(async (tx) => {
      const target = await tx.ticket.findFirst({ where: approvalWhere(token), select: { id: true } });
      if (!target) throw new OperationError("Este link está indisponível ou expirou.");
      await lockTicket(tx, target.id);
      const ticket = await tx.ticket.findFirst({
        where: { id: target.id, ...approvalWhere(token) },
        select: { id: true, approvalRecipient: true },
      });
      if (!ticket) throw new OperationError("Este link está indisponível ou expirou.");

      await checkRepair(tx, ticket.id, true);
      const selected = await tx.quote.findFirst({
        where: { id: quote, ticketId: ticket.id, status: "ENVIADO_PROPRIETARIO" },
        select: { id: true, providerId: true, totalCost: true },
      });
      if (!selected) throw new OperationError("Este orçamento não está mais disponível.");

      const now = new Date();
      await tx.quote.update({
        where: { id: quote }, data: approved
          ? { status: "APROVADO", approvedAt: now, approvalIp: ip, approvedBy: name }
          : { status: "RECUSADO" },
      });
      if (approved) await tx.quote.updateMany({
        where: { ticketId: ticket.id, status: { in: ["ENVIADO_PROPRIETARIO", "PENDENTE"] } },
        data: { status: "RECUSADO" },
      });
      const left = approved ? 0 : await tx.quote.count({ where: { ticketId: ticket.id, status: "ENVIADO_PROPRIETARIO" } });
      const closed = approved || !left;
      if (closed) await tx.ticket.update({
        where: { id: ticket.id },
        data: {
          status: approved ? "APROVADO_AGENDAMENTO" : "EM_COTACAO",
          ...(approved ? {
            assignedProviderId: selected.providerId,
            scheduledStartAt, scheduledEndAt, paymentPayer, paymentDocument,
            paymentPaidAt: null, finalizedAt: null,
          } : {}),
          approvalToken: null, approvalExpiresAt: null,
        },
      });
      await tx.ticketLog.create({
        data: {
          ticketId: ticket.id, action: approved ? "Orçamento aprovado pelo link" : "Orçamento recusado pelo link",
          details: approved
            ? `Orçamento de R$ ${selected.totalCost.toFixed(2).replace(".", ",")}. Nome informado: ${name}. Período: ${shortDate.format(scheduledStartAt!)} a ${shortDate.format(scheduledEndAt!)}. Pagamento por: ${responsibilities[paymentPayer!]}. Documento: ${paymentDocuments[paymentDocument!]}.`
            : `Orçamento de R$ ${selected.totalCost.toFixed(2).replace(".", ",")}. Nome informado: ${name}.${reason ? ` Motivo: ${reason}` : ""}`,
          ipAddress: ip, createdAt: now,
        },
      });
      return closed;
    });
    return {
      closed,
      success: approved ? "Orçamento aprovado. A imobiliária vai organizar a visita."
        : closed ? "Recusa registrada. A imobiliária poderá solicitar novos orçamentos." : "Recusa registrada.",
    };
  } catch (error) {
    return actionError(error);
  }
}
