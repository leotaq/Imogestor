import type { Prisma } from "@/generated/prisma/client";
import { approvalTokenSchema, tokenHash } from "./approval";
import { getDatabase } from "./db";
import { eligible, paused } from "./repair-rules";
import { OperationError } from "./ticket-write";

export async function repairsReady(db: Prisma.TransactionClient = getDatabase()) {
  const [row] = await db.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."OwnerRepair"') IS NOT NULL AS ready`;
  return row.ready;
}

export async function checkRepair(db: Prisma.TransactionClient, ticketId:string, invalidate=false) {
  if (!await repairsReady(db)) return;
  const r=await db.ownerRepair.findUnique({where:{ticketId}});
  if (paused(r?.phase)) throw new OperationError("Resolva o reparo do proprietário na gestão patrimonial antes de continuar.");
  if (invalidate && r?.linkHash) await db.ownerRepair.update({where:{ticketId}, data:{phase:"released",linkHash:null,expires:null}});
}

export async function byRepairLink(token:string, db:Prisma.TransactionClient=getDatabase()) {
  if (!approvalTokenSchema.safeParse(token)) return null;
  const r=await db.ownerRepair.findUnique({where:{linkHash:tokenHash(token)},include:{ticket:{select:{
    protocol:true,category:true,deletedAt:true,responsibility:true,status:true,scheduledAt:true,scheduledStartAt:true,scheduledEndAt:true,
  }}}});
  if (!r || !r.expires || r.expires<=new Date() || r.ticket.deletedAt || !["invited","revise","active"].includes(r.phase)) return null;
  if (r.deadline ? r.ticket.status!=="EM_EXECUCAO" : !eligible(r.ticket)) return null;
  return r;
}
