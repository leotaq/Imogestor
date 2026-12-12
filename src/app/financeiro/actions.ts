"use server";

import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { received, reopened, documentLog } from "@/lib/finance";
import { ticketId } from "@/lib/ticket-validation";
import { actionError, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";
import { paymentDocuments } from "@/lib/tickets";
import { z } from "zod";

export async function recordDocument(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(managementRoles);
  const result = z.object({ id: ticketId, version: z.string().max(100), reference: z.string().trim().min(1).max(100).optional() }).safeParse(Object.fromEntries(form));
  if (!result.success) return { error: "Informe o número ou a referência do documento." };
  const { id, reference, version } = result.data;
  try {
    await getDatabase().$transaction(async tx => {
      const ticket = await lockedTicket(tx, user, id);
      const doc = ticket.paymentDocument;
      if (!doc || doc === "SEM_DOCUMENTO" || ticket.status === "CANCELADO" ||
          !await tx.quote.findFirst({ where: { ticketId: id, status: "APROVADO" }, select: { id: true } })) {
        throw new OperationError("Esta ordem não exige documento financeiro.");
      }
      const last = await tx.ticketLog.findFirst({ where: { ticketId: id, ...documentLog },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      if ((last?.id ?? "") !== version || (last?.action === received) === Boolean(reference)) {
        throw new OperationError("O registro mudou. Atualize a página.");
      }
      await tx.ticketLog.create({ data: { ticketId: id, userId: user.id, isInternal: true,
        action: reference ? received : reopened, details: [paymentDocuments[doc], reference].filter(Boolean).join(" · ") } });
    });
    refreshTicket(id);
    return { success: "Documento atualizado." };
  } catch (error) { return actionError(error); }
}
