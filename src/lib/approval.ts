import { createHash } from "node:crypto";
import { z } from "zod";
import { getDatabase } from "@/lib/db";

export const approvalTokenSchema = z.string().regex(/^[a-zA-Z0-9_-]{43}$/);
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export function approvalWhere(token: string) {
  return {
    deletedAt: null, approvalToken: tokenHash(token), approvalExpiresAt: { gt: new Date() },
    status: "AGUARDANDO_APROVACAO" as const,
  };
}

export function getApproval(token: string) {
  if (!approvalTokenSchema.safeParse(token).success) return null;
  return getDatabase().ticket.findFirst({
    where: approvalWhere(token),
    select: {
      protocol: true, category: true, urgency: true, description: true, approvalExpiresAt: true,
      createdAt: true, slaDeadline: true, responsibility: true,
      quotes: {
        where: { status: "ENVIADO_PROPRIETARIO" },
        orderBy: [{ totalCost: "asc" }, { id: "asc" }],
        select: { id: true, laborCost: true, materialCost: true, totalCost: true,
          estimatedDays: true, warrantyDays: true, description: true, provider: { select: { name: true, sourcePersonId: true } } },
      },
      media: { where: { stage: "ABERTURA", fileType: "IMAGE" }, take: 12, select: { url: true } },
    },
  });
}
