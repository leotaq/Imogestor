import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { ticketScope, type Actor } from "@/lib/ticket-policy";
import { mediaStorage, prepareMedia } from "@/lib/storage";
import { uploadsSchema } from "@/lib/ticket-validation";
import { saoPauloParts } from "@/lib/tickets";

export type ActionFeedback = { error?: string; success?: string };
export class OperationError extends Error {}

export function actionError(error: unknown): ActionFeedback {
  if (error instanceof OperationError) return { error: error.message };
  console.error("Falha em uma operação de ordem de serviço.", error);
  return { error: "Não foi possível concluir a operação. Tente novamente." };
}

export function refreshTicket(id: string) {
  revalidatePath("/gestao");
  revalidatePath("/financeiro");
  revalidatePath("/ordens");
  revalidatePath(`/ordens/${id}`);
  revalidatePath("/imoveis", "layout");
}

export async function lockTicket(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "novo_gestor"."Ticket" WHERE "id" = ${id} FOR UPDATE`;
}

export async function lockedTicket(tx: Prisma.TransactionClient, user: Actor, id: string) {
  await lockTicket(tx, id);
  const ticket = await tx.ticket.findFirst({ where: { id, ...ticketScope(user) } });
  if (!ticket) throw new OperationError("Ordem de serviço indisponível.");
  return ticket;
}

export async function nextProtocol(tx: Prisma.TransactionClient, now: Date) {
  const { year } = saoPauloParts(now);
  const prefix = `OS-${year}-%`;
  const [sequence] = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "novo_gestor"."TicketSequence" ("year", "value")
    SELECT ${year}::int, COALESCE(MAX(
      CASE WHEN split_part("protocol", '-', 3) ~ '^[0-9]{1,9}$'
        THEN split_part("protocol", '-', 3)::int END
    ), 0) + 1 FROM "novo_gestor"."Ticket" WHERE "protocol" LIKE ${prefix}
    ON CONFLICT ("year") DO UPDATE
      SET "value" = GREATEST("TicketSequence"."value" + 1, EXCLUDED."value")
    RETURNING "value"
  `;
  return `OS-${year}-${String(sequence.value).padStart(4, "0")}`;
}

export async function saveMedia<T>(form: FormData, persist: (
  media: { id: string; url: string; fileType: "IMAGE" | "VIDEO" }[],
) => Promise<T>, photosOnly = false) {
  const files = form.getAll("files").filter((file) => !(file instanceof File && file.size === 0));
  const validated = uploadsSchema.safeParse(files);
  if (!validated.success) throw new OperationError("Envie até 5 arquivos de até 10 MB cada, com limite total de 25 MB.");

  const written: string[] = [];
  const attachments: { id: string; url: string; fileType: "IMAGE" | "VIDEO" }[] = [];
  try {
    for (const file of validated.data) {
      const media = await prepareMedia(file);
      if (photosOnly && media?.fileType !== "IMAGE") throw new OperationError("Use apenas fotos válidas em JPEG, PNG ou WebP.");
      if (!media) throw new OperationError("Formato inválido. Use imagens JPEG, PNG ou WebP, ou vídeos MP4 ou WebM.");
      await mediaStorage.put(media.key, media.bytes);
      written.push(media.key);
      attachments.push({ id: media.id, url: media.url, fileType: media.fileType });
    }
    return await persist(attachments);
  } catch (error) {
    const cleanup = await Promise.allSettled(written.map((key) => mediaStorage.remove(key)));
    if (cleanup.some((result) => result.status === "rejected")) console.error("Falha ao remover anexos de uma operação interrompida.");
    throw error;
  }
}
