import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "./db";

export async function reviewsReady(db:Prisma.TransactionClient=getDatabase()){
  const [row]=await db.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."TechnicalReview"') IS NOT NULL AS ready`;
  return row.ready;
}
