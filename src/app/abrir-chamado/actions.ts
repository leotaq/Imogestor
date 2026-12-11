"use server";

import { z } from "zod";
import { getDatabase } from "@/lib/db";
import { categories, requesterTypes, urgencies, slaHours } from "@/lib/tickets";
import { clientIp, limitPublicIntake } from "@/lib/public-request";
import { actionError, nextProtocol, OperationError, refreshTicket, saveMedia, type ActionFeedback } from "@/lib/ticket-write";

function validCpf(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (length: number) => [...cpf.slice(0, length)].reduce(
    (sum, current, index) => sum + Number(current) * (length + 1 - index), 0,
  ) * 10 % 11 % 10;
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

const intake = z.object({
  code: z.string().trim().min(1).max(80),
  cpf: z.string().max(20).transform((value) => value.replace(/[.\s-]/g, "")).refine(validCpf),
  name: z.string().trim().min(3).max(120),
  requesterType: z.enum(Object.keys(requesterTypes) as (keyof typeof requesterTypes)[]),
  phone: z.string().trim().regex(/^[0-9+().\s-]{10,24}$/)
    .refine((value) => /^\d{10,13}$/.test(value.replace(/\D/g, ""))),
  category: z.enum(Object.keys(categories) as (keyof typeof categories)[]),
  urgency: z.enum(Object.keys(urgencies) as (keyof typeof urgencies)[]),
  description: z.string().trim().min(15).max(4000),
  website: z.literal(""),
});

export type IntakeFeedback = ActionFeedback & { protocol?: string };

export async function submitPublicTicket(_: IntakeFeedback, form: FormData): Promise<IntakeFeedback> {
  const parsed = intake.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Confira o código do imóvel, o CPF, o telefone e os dados do chamado." };
  const data = parsed.data;
  try {
    await limitPublicIntake(await clientIp());
    const db = getDatabase();
    const properties = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM public.properties WHERE lower(btrim(code)) = lower(${data.code}) LIMIT 2
    `;
    if (properties.length !== 1) throw new OperationError("Não foi possível localizar o imóvel com esse código. Confira com a imobiliária.");

    const ticket = await saveMedia(form, (files) => db.$transaction(async (tx) => {
      const now = new Date();
      const protocol = await nextProtocol(tx, now);
      return tx.ticket.create({
        data: {
          protocol, sourcePropertyId: properties[0].id, requesterName: data.name,
          requesterType: data.requesterType,
          requesterContact: data.phone.replace(/[^\d+]/g, ""),
          category: data.category, urgency: data.urgency, description: data.description,
          slaDeadline: new Date(now.getTime() + slaHours[data.urgency] * 3_600_000),
          media: { create: files.map((file) => ({ ...file, stage: "ABERTURA" })) },
          logs: { create: [
            { action: "Chamado aberto pelo formulário público", details: "Aguardando conferência pela imobiliária." },
            { action: "Dados declarados na abertura", details: `CPF final ${data.cpf.slice(-4)}. Vínculo com o imóvel pendente de conferência.`, isInternal: true },
          ] },
        }, select: { id: true, protocol: true },
      });
    }));
    refreshTicket(ticket.id);
    return { protocol: ticket.protocol };
  } catch (error) {
    return actionError(error);
  }
}
