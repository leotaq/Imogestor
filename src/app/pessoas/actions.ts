"use server";

import { roleScope } from "@/lib/roles";

import { internalOrders } from "@/lib/internal-orders";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { contactFields, contactFilter, contactInput, nameKey, resolveContact } from "@/lib/contacts";
import { TicketCategory } from "@/generated/prisma/enums";
import { assignmentRoles, internalRoles, managementRoles } from "@/lib/roles";
import { actionError, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";
import { ticketId } from "@/lib/ticket-validation";

export async function findContacts(term: string, property?: string) {
  await requireUser(internalRoles);
  const query = z.string().trim().max(120).parse(term);
  if (query.length < 2 && !z.uuid().safeParse(property).success) return [];
  return getDatabase().contact.findMany({
    where: query.length >= 2 ? contactFilter(query) : { tickets: { some: { deletedAt: null, sourcePropertyId: property } } },
    select: contactFields, take: 15, orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

const change = contactInput.extend({
  id: z.uuid().optional(), version: z.coerce.number().int().nonnegative().optional(),
  ticket: ticketId.optional(),
});

export async function saveContact(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const user = await requireUser(internalRoles);
  const result = change.safeParse(Object.fromEntries(form));
  if (!result.success) return { error: "Confira o vínculo, o nome completo e o WhatsApp com DDD." };
  const { id, version, ticket, ...values } = result.data;
  if ((ticket || id) && !managementRoles.includes(user.role)) return { error: "Apenas a gestão pode alterar cadastros." };
  try {
    await getDatabase().$transaction(async tx => {
      if (id) {
        if (ticket || version === undefined) throw new OperationError("Confira o cadastro.");
        const updated = await tx.contact.updateMany({ where: { id, version, kind: values.kind },
          data: { name: values.name, phone: values.phone, nameKey: nameKey(values.name), version: { increment: 1 } } });
        if (!updated.count) throw new OperationError("O contato mudou. Atualize a página.");
        return;
      }
      const contact = await resolveContact(tx, values);
      if (ticket) {
        const order = await lockedTicket(tx, user, ticket);
        if ((await internalOrders([ticket],tx)).has(ticket)) throw new OperationError("Use os participantes da ordem interna.");
        if (order.requesterType && order.requesterType !== contact.kind) throw new OperationError("Confira o vínculo informado na ordem.");
        if (order.contactId) throw new OperationError("Esta ordem já tem um contato vinculado.");
        await tx.ticket.update({ where: { id: ticket }, data: {
          contactId: contact.id, requesterName: order.requesterName ?? contact.name,
          requesterContact: order.requesterContact ?? contact.phone, requesterType: order.requesterType ?? contact.kind,
        } });
        await tx.ticketLog.create({ data: { ticketId: ticket, userId: user.id, actorRole: user.role, isInternal: true,
          action: "Contato vinculado", details: "Contato adicionado ao cadastro de pessoas." } });
      }
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return { error: "Este contato já está cadastrado." };
    return actionError(error);
  }
  revalidatePath("/pessoas");
  revalidatePath("/ordens/nova");
  if (ticket) refreshTicket(ticket);
  return { success: id ? "Contato atualizado." : "Contato salvo no cadastro de pessoas." };
}

export async function updateSpecialties(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  await requireUser(assignmentRoles);
  const parsed = z.object({ id: ticketId, specialties: z.array(z.enum(TicketCategory)).max(6) })
    .safeParse({ id: form.get("id"), specialties: form.getAll("specialties") });
  if (!parsed.success) return { error: "Confira as especialidades selecionadas." };
  const { count } = await getDatabase().user.updateMany({
    where: { id: parsed.data.id, ...roleScope(["PRESTADOR"]), active: true },
    data: { specialties: [...new Set(parsed.data.specialties)] },
  });
  if (!count) return { error: "Prestador indisponível." };
  revalidatePath("/pessoas");
  return { success: "Especialidades atualizadas." };
}
