import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "./db";
import { slaHours } from "./tickets";

export const hoursSchema = z.coerce.number().int().min(1).max(8760);
export const defaultsSchema = z.object({
  BAIXA: hoursSchema, MEDIA: hoursSchema, ALTA: hoursSchema, EMERGENCIAL: hoursSchema,
}).refine(h=>h.BAIXA>=h.MEDIA && h.MEDIA>=h.ALTA && h.ALTA>=h.EMERGENCIAL);
export const slaScope="service:hours";
export async function serviceHours(tx:Prisma.TransactionClient=getDatabase()){
  const [schema]=await tx.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."NoticeSettings"') IS NOT NULL AS ready`;
  if(!schema.ready) return slaHours;
  const row=await tx.noticeSettings.findUnique({where:{scope:slaScope}});
  return defaultsSchema.safeParse(row?.config).data ?? slaHours;
}
