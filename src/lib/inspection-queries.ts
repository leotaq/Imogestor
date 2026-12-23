import { getDatabase } from "./db";
import { accountIdentity, getAccountNames, getNovabasePeople, getNovabaseProperties } from "./novabase-catalog";
import { inspectionManagers, roleScope } from "./roles";
import { canSeeInspection } from "./inspections";
import type { Actor } from "./ticket-policy";
import type { Prisma } from "@/generated/prisma/client";

export function inspectionScope(actor:Actor):Prisma.InspectionWhereInput {
  if(inspectionManagers.includes(actor.role)) return {};
  if(actor.role==="VISTORIADOR") return {inspectorId:actor.id};
  return {id:{in:[]}};
}
export async function inspectionPeople() {
  const rows=await getDatabase().user.findMany({where:{active:true,...roleScope(["VISTORIADOR"])},
    select:{id:true,...accountIdentity}});
  const people=await getNovabasePeople(rows.flatMap(r=>r.sourcePersonId?[r.sourcePersonId]:[]));
  const names=new Map(people.filter(p=>p.active).map(p=>[p.id,p.name]));
  return rows.flatMap(r=>{
    const name=r.sourcePersonId?names.get(r.sourcePersonId):r.name;
    return name?[{id:r.id,name}]:[];
  }).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
}
export async function inspectionRows(actor:Actor,where:Prisma.InspectionWhereInput={},skip=0,take=30,agenda:boolean|"history"=false) {
  const db=getDatabase(),scope={AND:[inspectionScope(actor),where]};
  const [total,rows]=await Promise.all([
    db.inspection.count({where:scope}),
    db.inspection.findMany({where:scope,orderBy:agenda==="history"?[{updatedAt:"desc"},{id:"desc"}]:agenda?[{scheduledStart:"asc"}]:[{priority:"desc"},{createdAt:"desc"}],skip,take,
      include:{requester:{select:accountIdentity},inspector:{select:accountIdentity}}}),
  ]);
  const [properties,nameOf]=await Promise.all([
    getNovabaseProperties([...new Set(rows.map(r=>r.propertyId))]),
    getAccountNames(rows.flatMap(r=>[r.requester,...(r.inspector?[r.inspector]:[])])),
  ]);
  const byId=new Map(properties.map(p=>[p.id,p]));
  return {total,rows:rows.map(r=>({...r,property:byId.get(r.propertyId),requesterName:nameOf(r.requester).name,
    inspectorName:r.inspector?nameOf(r.inspector).name:null}))};
}
export async function inspectionDetail(actor:Actor,id:string) {
  const db=getDatabase();
  const row=await db.inspection.findFirst({where:{AND:[inspectionScope(actor),{id}]},include:{
    requester:{select:accountIdentity},inspector:{select:accountIdentity},
    events:{orderBy:[{createdAt:"desc"},{id:"desc"}],include:{actor:{select:accountIdentity}}},
    related:{select:{id:true,protocol:true}},
  }});
  if(!row || !canSeeInspection(actor,row)) return null;
  const [[property],nameOf]=await Promise.all([
    getNovabaseProperties([row.propertyId]),
    getAccountNames([row.requester,...(row.inspector?[row.inspector]:[]),...row.events.map(e=>e.actor)]),
  ]);
  return {...row,property,requesterName:nameOf(row.requester).name,inspectorName:row.inspector?nameOf(row.inspector).name:null,
    events:row.events.map(e=>({...e,actorName:nameOf(e.actor).name}))};
}
