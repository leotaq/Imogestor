import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "./db";
import { storedParticipants, type Participant } from "./participants";
import { OperationError } from "./ticket-write";

export async function internalReady(db:Prisma.TransactionClient=getDatabase()){
  const [row]=await db.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."InternalOrder"') IS NOT NULL AS ready`;
  return row.ready;
}
export async function internalOrders(ids:string[],db:Prisma.TransactionClient=getDatabase()){
  const map=new Map<string,{revision:string; participants:Participant[]}>();
  if (ids.length && await internalReady(db)) {
    const rows=await db.internalOrder.findMany({where:{ticketId:{in:ids}}});
    for(const r of rows) map.set(r.ticketId,{revision:r.revision,participants:storedParticipants.parse(r.participants)});
  }
  return map;
}
export async function requireIntakeManager(db:Prisma.TransactionClient,id:string,userId:string){
  if (!(await internalOrders([id],db)).has(id)) return;
  const assignment=await db.ticketAssignment.findUnique({where:{ticketId:id}});
  if (assignment?.managerId!==userId) throw new OperationError("A triagem desta ordem interna cabe ao gestor patrimonial responsável.");
}
