import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { whatsappPhoneSchema } from "@/lib/credentials";
import { OperationError } from "@/lib/ticket-write";

export const contactInput = z.object({
  kind: z.enum(["INQUILINO", "PROPRIETARIO"]),
  name: z.string().trim().min(3).max(120).transform(value => value.replace(/\s+/g, " ")),
  phone: whatsappPhoneSchema,
});

export const contactFields = { id: true, name: true, phone: true, kind: true, version: true } as const;
export type ContactRow = Prisma.ContactGetPayload<{ select: typeof contactFields }>;

export function nameKey(value: string) {
  return value.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").toLowerCase();
}

export function contactFilter(term: string): Prisma.ContactWhereInput {
  const digits = term.replace(/\D/g, "");
  return digits && /^[+()\d .-]+$/.test(term) ? { phone: { contains: digits } } : { nameKey: { contains: nameKey(term) } };
}

export async function resolveContact(tx: Prisma.TransactionClient, data: z.infer<typeof contactInput>, id?: string) {
  const key = { kind: data.kind, phone: data.phone, nameKey: nameKey(data.name) };
  if (id) {
    const match = await tx.contact.findFirst({ where: { id, ...key }, select: contactFields });
    if (!match) throw new OperationError("O contato mudou. Selecione novamente ou cadastre um novo solicitante.");
    return match;
  }
  // A chave composta permite que familiares compartilhem um telefone.
  await tx.contact.createMany({ data: [{ ...key, name: data.name }], skipDuplicates: true });
  return tx.contact.findUniqueOrThrow({ where: { kind_phone_nameKey: key }, select: contactFields });
}
