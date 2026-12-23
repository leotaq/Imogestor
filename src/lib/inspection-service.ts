import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { inspectionManagers, roleScope } from "./roles";
import { getNovabasePeople, getNovabaseProperties } from "./novabase-catalog";
import { OperationError } from "./ticket-write";
import type { Actor } from "./ticket-policy";
import { canSeeInspection, checkRequest, inspectionTypes, propertyInspectionKind, requestSchema, scheduleWindow } from "./inspections";
import { dateTime, parseSaoPauloDate, saoPauloDateInput } from "./tickets";
import { z } from "zod";

type Tx=Prisma.TransactionClient;
type InspectionRow=Prisma.InspectionGetPayload<object>;
const manager=(a:Actor)=>inspectionManagers.includes(a.role);
function requireManager(a:Actor) {
  if(!manager(a)) throw new OperationError("Apenas a gestão pode realizar esta ação.");
}
function requireInspector(a:Actor,r:InspectionRow) {
  if(a.role!=="VISTORIADOR" || a.id!==r.inspectorId) throw new OperationError("Apenas o vistoriador atribuído pode realizar esta ação.");
}
async function activeInspector(tx:Tx,id:string) {
  const user=await tx.user.findFirst({where:{id,active:true,...roleScope(["VISTORIADOR"])},
    select:{id:true,sourcePersonId:true}});
  if(!user || user.sourcePersonId && !(await getNovabasePeople([user.sourcePersonId],tx))[0]?.active)
    throw new OperationError("Selecione um vistoriador ativo.");
}
async function locked(tx:Tx,actor:Actor,id:string,revision:number) {
  await tx.$queryRaw`SELECT id FROM novo_gestor."Inspection" WHERE id=${id}::uuid FOR UPDATE`;
  const row=await tx.inspection.findUnique({where:{id}});
  if(!row || !canSeeInspection(actor,row)) throw new OperationError("Vistoria indisponível.");
  if(row.revision!==revision) throw new OperationError("A vistoria mudou. Atualize a página.");
  return row;
}
type Recipient={id:string;role:Role};
async function event(tx:Tx,row:InspectionRow,actor:Actor,action:string,note:string,recipients:Recipient[]) {
  await tx.inspectionNotice.updateMany({where:{sentAt:null,supersededAt:null,event:{inspectionId:row.id}},
    data:{supersededAt:new Date()}});
  const entry=await tx.inspectionEvent.create({data:{inspectionId:row.id,actorId:actor.id,actorRole:actor.role,action,note}});
  const unique=[...new Map(recipients.filter(r=>r.id!==actor.id || r.role!==actor.role).map(r=>[r.id+":"+r.role,r])).values()];
  const period=row.status==="AGENDADA" && row.scheduledStart && row.scheduledEnd ? " "+dateTime.formatRange(row.scheduledStart,row.scheduledEnd)+" (Brasília)." : "";
  if(unique.length) await tx.inspectionNotice.createMany({data:unique.map(r=>({
    eventId:entry.id,recipientId:r.id,recipientRole:r.role,
    message:"Olá! A vistoria "+row.protocol+" · "+inspectionTypes[row.type]+" teve uma atualização. "+action+"."+period+" Consulte o Imogestor para os detalhes.",
  }))});
}
const requester=(r:InspectionRow):Recipient=>({id:r.requesterId,role:r.requesterRole});
const inspector=(r:InspectionRow):Recipient[]=>r.inspectorId?[{id:r.inspectorId,role:"VISTORIADOR"}]:[];

export async function createInspection(tx:Tx,actor:Actor,input:z.infer<typeof requestSchema>) {
  requireManager(actor);
  const issue=checkRequest(input,saoPauloDateInput(new Date()));
  if(issue) throw new OperationError(issue);
  if(!(await getNovabaseProperties([input.propertyId],tx)).length) throw new OperationError("Imóvel indisponível.");
  if(input.inspectorId) await activeInspector(tx,input.inspectorId);
  if(input.relatedId) {
    const previous=await tx.inspection.findFirst({where:{id:input.relatedId,propertyId:input.propertyId,status:"FINALIZADA"}});
    if(!previous) throw new OperationError("Escolha uma vistoria finalizada do mesmo imóvel.");
  }
  const year=Number(saoPauloDateInput(new Date()).slice(0,4));
  const [seq]=await tx.$queryRaw<{value:number}[]>`
    INSERT INTO novo_gestor."InspectionSequence" ("year","value") VALUES (${year}::int,1)
    ON CONFLICT ("year") DO UPDATE SET "value"=novo_gestor."InspectionSequence"."value"+1 RETURNING "value"`;
  const row=await tx.inspection.create({data:{
    protocol:"VI-"+year+"-"+String(seq.value).padStart(4,"0"),propertyId:input.propertyId,type:input.type,
    requesterId:actor.id,requesterRole:actor.role,inspectorId:input.inspectorId||null,
    relatedId:input.relatedId||null,reference:input.reference,instructions:input.instructions,accessNotes:input.accessNotes,
    desiredBy:input.desiredBy?parseSaoPauloDate(input.desiredBy):null,
    keyPickup:input.keyPickup,accessContact:input.accessContact,priority:input.priority,
  }});
  await event(tx,row,actor,"Solicitação criada","",inspector(row));
  return row;
}
export const changeSchema=z.object({
  id:z.uuid(),revision:z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0)),
  intent:z.enum(["assign","schedule","performed","reschedule","close","cancel"]),
  inspectorId:z.string().max(100).default(""),
  day:z.string().default(""),from:z.string().default(""),to:z.string().default(""),
  reason:z.string().trim().max(1000).default(""),
});
export async function changeInspection(tx:Tx,actor:Actor,input:z.infer<typeof changeSchema>) {
  const row=await locked(tx,actor,input.id,input.revision);
  let data:Prisma.InspectionUncheckedUpdateInput={};
  let action="",note=input.reason,recipients:Recipient[]=[];
  switch(input.intent) {
    case "assign":
      requireManager(actor);
      if(!["SOLICITADA","AGENDADA","REAGENDAR"].includes(row.status)) throw new OperationError("A atribuição já está encerrada.");
      if(!input.inspectorId || input.inspectorId===row.inspectorId) throw new OperationError("Selecione outro vistoriador.");
      if(row.inspectorId && note.length<3) throw new OperationError("Informe o motivo da troca.");
      await activeInspector(tx,input.inspectorId);
      if(row.inspectorId) await tx.inspectionNotice.updateMany({where:{recipientId:row.inspectorId,recipientRole:"VISTORIADOR",sentAt:null,
        supersededAt:null,event:{inspectionId:row.id}},data:{supersededAt:new Date()}});
      data={inspectorId:input.inspectorId,status:"SOLICITADA",scheduledStart:null,scheduledEnd:null};
      action="Vistoriador atribuído"; recipients=[requester(row),{id:input.inspectorId,role:"VISTORIADOR"}]; break;
    case "schedule": {
      if(!manager(actor)) requireInspector(actor,row);
      if(!row.inspectorId || !["SOLICITADA","AGENDADA","REAGENDAR"].includes(row.status)) throw new OperationError("Atribua um vistoriador antes de agendar.");
      if(row.status==="AGENDADA" && note.length<3) throw new OperationError("Informe o motivo do reagendamento.");
      const window=scheduleWindow(input.day,input.from,input.to);
      if(!window) throw new OperationError("Informe uma data válida e horários de início e término em ordem.");
      await activeInspector(tx,row.inspectorId);
      const inspectorId=row.inspectorId;
      await tx.$queryRaw`SELECT id FROM novo_gestor."User" WHERE id=${inspectorId} FOR UPDATE`;
      // Serialize bookings for this property even when the inspectors differ.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${row.propertyId}::text, 17))`;
      const conflict=await tx.inspection.findFirst({where:{id:{not:row.id},OR:[{inspectorId},{propertyId:row.propertyId}],status:"AGENDADA",
        scheduledStart:{lt:window.end},scheduledEnd:{gt:window.start}},select:{inspectorId:true}});
      if(conflict) throw new OperationError(conflict.inspectorId===inspectorId
        ? "O vistoriador já tem uma visita nesse horário."
        : "Este imóvel já tem uma vistoria nesse horário. Escolha outro intervalo.");
      data={status:"AGENDADA",scheduledStart:window.start,scheduledEnd:window.end};
      action=row.status!=="SOLICITADA"?"Visita reagendada":"Visita agendada";
      note=[dateTime.format(window.start)+" a "+dateTime.format(window.end),note].filter(Boolean).join(" · ");
      recipients=[requester(row),...inspector(row)]; break;
    }
    case "reschedule":
      if(!manager(actor)) requireInspector(actor,row);
      if(row.status!=="AGENDADA" || note.length<3) throw new OperationError("Informe o motivo para liberar o horário agendado.");
      data={status:"REAGENDAR",scheduledStart:null,scheduledEnd:null};
      action="Reagendamento necessário";recipients=[requester(row),...inspector(row)];break;
    case "performed":
      requireInspector(actor,row);
      if(row.status!=="AGENDADA" || !row.scheduledStart || row.scheduledStart>new Date())
        throw new OperationError("Aguarde o início da visita agendada.");
      data={status:"REALIZADA",performedAt:new Date()};action="Realização informada pelo vistoriador";recipients=[requester(row)];break;
    case "close":
      requireManager(actor);
      if(row.status!=="REALIZADA" || !row.performedAt) throw new OperationError("Aguarde a confirmação do vistoriador.");
      data={status:"FINALIZADA"};action="Solicitação encerrada";recipients=[requester(row),...inspector(row)];
      await tx.propertyEvent.create({data:{id:randomUUID(),propertyId:row.propertyId,kind:propertyInspectionKind(row.type),
        occurredOn:saoPauloDateInput(row.performedAt),room:"",description:"Solicitação "+row.protocol+" encerrada. Consulte o laudo no SAMI.",
        authorId:actor.id,authorRole:actor.role,inspectionId:row.id}});break;
    case "cancel":
      requireManager(actor);
      if(["REALIZADA","FINALIZADA","CANCELADA"].includes(row.status) || note.length<3) throw new OperationError("Informe o motivo para cancelar uma vistoria em aberto.");
      data={status:"CANCELADA"};action="Vistoria cancelada";recipients=[requester(row),...inspector(row)];break;
  }
  const updated=await tx.inspection.update({where:{id:row.id},data:{...data,revision:{increment:1}}});
  await event(tx,updated,actor,action,note,recipients);
  return updated;
}
