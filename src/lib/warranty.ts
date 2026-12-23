import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "./db";
import { accountIdentity } from "./novabase-catalog";

const day = 86400000;
export function warrantyEnd(finalizedAt: Date | null, days: number, now: number) {
  if (!finalizedAt || days <= 0 || finalizedAt.getTime() > now) return null;
  const end = new Date(finalizedAt.getTime() + days * day);
  return end.getTime() > now ? end : null;
}

type Source = { id:string; category:string; sourcePropertyId:string|null; propertyId:string|null };
function group(t: Source) {
  if (t.sourcePropertyId) return "source:"+t.sourcePropertyId+":"+t.category;
  return t.propertyId ? "legacy:"+t.propertyId+":"+t.category : null;
}

export function warrantyKey(id:string, quote:string, end:Date) {
  return id+":budget:garantia-"+quote+"-"+end.getTime();
}

export type Warranty = {
  key:string; providerId:string; quote:string; previousId:string; protocol:string; description:string;
  start:Date; ends:Date; days:number; provider:{name:string;sourcePersonId:string|null;phone:string|null};
  reviewed:boolean;
};

// Only pass ids already visible to the management team. Query the whole page in batches.
export async function warrantyMatches(ids:string[], db:Prisma.TransactionClient=getDatabase(), now=Date.now()) {
  const result=new Map<string,Warranty[]>();
  if (!ids.length) return result;
  const selection={id:true,category:true,propertyId:true,sourcePropertyId:true} as const;
  const current=await db.ticket.findMany({
    where:{id:{in:ids},deletedAt:null,status:{in:["NOVO_CHAMADO","EM_COTACAO"]}},select:selection,
  });
  const groups=new Map<string,string[]>();
  for (const t of current) {
    const key=group(t);
    if (key) groups.set(key,[...(groups.get(key)??[]),t.id]);
  }
  if (!groups.size) return result;
  const source=current.flatMap(t=>t.sourcePropertyId?[t.sourcePropertyId]:[]);
  const legacy=current.flatMap(t=>!t.sourcePropertyId && t.propertyId?[t.propertyId]:[]);
  const quotes=await db.quote.findMany({
    where:{status:"APROVADO",warrantyDays:{gt:0},ticket:{
      status:"FINALIZADO",deletedAt:null,finalizedAt:{not:null},
      category:{in:[...new Set(current.map(t=>t.category))]},
      OR:[{sourcePropertyId:{in:source}},{sourcePropertyId:null,propertyId:{in:legacy}}],
    }},
    select:{id:true,providerId:true,warrantyDays:true,description:true,provider:{select:{...accountIdentity,phone:true}},
      ticket:{select:{...selection,protocol:true,finalizedAt:true}}},
    orderBy:{id:"asc"},
  });
  for (const q of quotes) {
    const t=q.ticket;
    const ends=warrantyEnd(t.finalizedAt,q.warrantyDays,now);
    if (!ends || !t.finalizedAt) continue;
    for (const id of groups.get(group(t)??"")??[]) {
      if (t.id===id) continue;
      const rows=result.get(id)??[];
      rows.push({key:warrantyKey(id,q.id,ends),quote:q.id,providerId:q.providerId,previousId:t.id,protocol:t.protocol,
        description:q.description,start:t.finalizedAt,ends,days:q.warrantyDays,provider:q.provider,reviewed:false});
      result.set(id,rows);
    }
  }
  if (!result.size) return result;
  const keys=[...result.values()].flat().map(m=>m.key);
  const [schema]=await db.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."NoticeFlag"') IS NOT NULL AS ready`;
  if (!schema.ready) return new Map<string,Warranty[]>();
  const flags=await db.noticeFlag.findMany({where:{scope:"team",key:{in:keys},done:true},select:{key:true}});
  const checked=new Set(flags.map(f=>f.key));
  for (const rows of result.values()) {
    for (const m of rows) m.reviewed=checked.has(m.key);
    rows.sort((a,b)=>Number(a.reviewed)-Number(b.reviewed)||a.ends.getTime()-b.ends.getTime());
  }
  return result;
}

export async function claimsReady(db:Prisma.TransactionClient=getDatabase()) {
  const [schema]=await db.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."WarrantyClaim"') IS NOT NULL AS ready`;
  return schema.ready;
}

export async function warrantyClaims(ids:string[], db:Prisma.TransactionClient=getDatabase()) {
  const result=new Map<string,{protocol:string;previousId:string;providerId:string}>();
  if (!ids.length || !await claimsReady(db)) return result;
  const rows=await db.warrantyClaim.findMany({
    where:{ticketId:{in:ids}},
    select:{ticketId:true,quote:{select:{providerId:true,ticket:{select:{id:true,protocol:true}}}}},
  });
  for (const {ticketId,quote} of rows) result.set(ticketId,{
    protocol:quote.ticket.protocol,previousId:quote.ticket.id,providerId:quote.providerId,
  });
  return result;
}
