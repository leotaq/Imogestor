"use server";

import { propertySearchTerm } from "@/lib/property-code";
import { serviceHours } from "@/lib/sla";
import { z } from "zod";
import { getDatabase } from "@/lib/db";
import { categories, requesterTypes, urgencies } from "@/lib/tickets";
import { clientIp, limitPublicIntake } from "@/lib/public-request";
import { actionError, nextProtocol, OperationError, refreshTicket, saveMedia, type ActionFeedback } from "@/lib/ticket-write";
import { trackingIdentity, trackingKey } from "@/lib/public-tracking";

const intake = trackingIdentity.extend({
  code: z.string().trim().min(1).max(80),
  name: z.string().trim().min(3).max(120),
  requesterType: z.enum(Object.keys(requesterTypes) as (keyof typeof requesterTypes)[]),
  category: z.enum(Object.keys(categories) as (keyof typeof categories)[]),
  urgency: z.enum(Object.keys(urgencies) as (keyof typeof urgencies)[]),
  description: z.string().trim().min(15).max(4000),
  website: z.literal(""),
});

type IntakeFeedback = ActionFeedback & { protocol?: string };

export async function submitPublicTicket(_: IntakeFeedback, form: FormData): Promise<IntakeFeedback> {
  const parsed = intake.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Confira o COD do imóvel, o CPF, o telefone e os dados do chamado." };
  const data = parsed.data;
  try {
    await limitPublicIntake(await clientIp());
    const db = getDatabase();
    const properties = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM public.properties WHERE lower(btrim(code)) IN (lower(${data.code}), lower(${propertySearchTerm(data.code)})) LIMIT 2
    `;
    if (properties.length !== 1) throw new OperationError("Não foi possível localizar o imóvel com esse COD. Confira com a imobiliária.");

    const ticket = await saveMedia(form, (files) => db.$transaction(async (tx) => {
      const now = new Date();
      const protocol = await nextProtocol(tx, now);
      return tx.ticket.create({
        data: {
          protocol, sourcePropertyId: properties[0].id, requesterName: data.name,
          requesterType: data.requesterType,
          requesterContact: data.phone, trackingKey: trackingKey(data),
          category: data.category, urgency: data.urgency, description: data.description,
          slaDeadline: new Date(now.getTime() + (await serviceHours(tx))[data.urgency] * 3_600_000),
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
