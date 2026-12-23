"use server";

import { getDatabase } from "@/lib/db";
import { allowTracking, clientIp } from "@/lib/public-request";
import { trackingIdentity, trackingKey } from "@/lib/public-tracking";
import { categories, closedStatuses, dateTime, statuses } from "@/lib/tickets";

const day = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export async function trackTickets(form: FormData) {
  const input = trackingIdentity.safeParse({ phone: form.get("phone"), cpf: form.get("cpf") });
  if (!input.success) {
    const fields = new Set(input.error.issues.map(issue => issue.path[0]));
    return { fieldErrors: {
      phone: fields.has("phone") ? "Informe um telefone válido com DDD." : undefined,
      cpf: fields.has("cpf") ? "Confira os 11 dígitos do CPF informado." : undefined,
    } };
  }
  try {
    if (!await allowTracking(await clientIp(), input.data.phone)) {
      return { error: "Limite de consultas atingido. Tente novamente em 15 minutos." };
    }
    const rows = await getDatabase().ticket.findMany({
      where: { trackingKey: trackingKey(input.data), deletedAt: null, status: { notIn: closedStatuses } },
      orderBy: [{ createdAt: "desc" }, { protocol: "desc" }],
      select: {
        protocol: true, category: true, status: true, createdAt: true,
        scheduledStartAt: true, scheduledEndAt: true,
      },
    });
    return { tickets: rows.map(row => ({
      protocol: row.protocol, category: categories[row.category], status: statuses[row.status],
      opened: dateTime.format(row.createdAt),
      schedule: row.scheduledStartAt ? day.formatRange(row.scheduledStartAt, row.scheduledEndAt ?? row.scheduledStartAt) : null,
    })) };
  } catch {
    return { error: "Consulta indisponível no momento. Tente novamente em alguns instantes." };
  }
}
