"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { documentStorage, prepareDocument } from "@/lib/storage";
import { requireUser } from "@/lib/access";
import { documentReviewRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { received, reopened, submitted, documentLog, documentLimit, providerDocumentScope } from "@/lib/finance";
import { ticketId } from "@/lib/ticket-validation";
import { actionError, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";
import { paymentDocuments } from "@/lib/tickets";
import { z } from "zod";

export async function recordDocument(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(documentReviewRoles);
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
      await tx.ticketLog.create({ data: { ticketId: id, userId: user.id, actorRole: user.role, isInternal: true,
        action: reference ? received : reopened, details: [paymentDocuments[doc], reference].filter(Boolean).join(" · ") } });
    });
    refreshTicket(id);
    revalidatePath("/notificacoes");
    revalidatePath("/ordens/"+id+"/comunicacao");
    return { success: "Documento atualizado." };
  } catch (error) { return actionError(error); }
}

export async function uploadDocument(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(["PRESTADOR"]);
  const parsed = z.object({
    id: ticketId, version: z.string().max(100),
    file: z.file().min(1).max(documentLimit),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Selecione um documento de até 4 MB." };
  const { id, file, version } = parsed.data;
  const db = getDatabase();
  const where = { id, ...providerDocumentScope(user.id) };
  const key = randomUUID();
  let uploaded = false;
  try {
    if (!await db.ticket.findFirst({ where, select: { id: true } })) {
      throw new OperationError("Documento indisponível para esta ordem.");
    }
    const item = await prepareDocument(file);
    if (!item) throw new OperationError("Envie um PDF válido ou uma foto JPEG, PNG ou WebP.");
    await documentStorage.put(key, item.bytes, item.mime);
    uploaded = true;
    await db.$transaction(async tx => {
      await lockedTicket(tx, user, id);
      const ticket = await tx.ticket.findFirst({ where, select: {
        paymentDocument: true,
        logs: { where: documentLog, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { id: true, action: true } },
      } });
      const last = ticket?.logs[0];
      if (!ticket?.paymentDocument || last?.action === received || (last?.id ?? "") !== version) {
        throw new OperationError("O documento mudou. Atualize a ordem antes de continuar.");
      }
      await tx.financialDocument.create({ data: {
        id: key, ticketId: id, providerId: user.id, mime: item.mime,
        kind: ticket.paymentDocument, sizeBytes: item.bytes.length,
      } });
      await tx.ticketLog.create({ data: {
        ticketId: id, userId: user.id, actorRole: user.role, isInternal: true, action: submitted,
        details: paymentDocuments[ticket.paymentDocument] + " · A conferir",
      } });
    });
  } catch (error) {
    if (uploaded) await documentStorage.remove(key).catch(() => console.error("Falha ao limpar envio fiscal interrompido.", key));
    return actionError(error);
  }
  refreshTicket(id);
  revalidatePath("/notificacoes");
  revalidatePath("/ordens/"+id+"/comunicacao");
  return { success: "Documento enviado para conferência." };
}
