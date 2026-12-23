"use server";

import {linkInspection} from "@/lib/contract-service";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { inspectionRoles, inspectionManagers, assignmentRoles } from "@/lib/roles";
import { requestSchema } from "@/lib/inspections";
import { changeInspection, changeSchema, createInspection } from "@/lib/inspection-service";
import { actionError, OperationError, type ActionFeedback } from "@/lib/ticket-write";
import { searchNovabaseProperties } from "@/lib/novabase-catalog";

function refresh(id:string) {
  for(const path of ["/vistorias","/vistorias/agenda","/vistorias/avisos","/imoveis","/notificacoes"]) revalidatePath(path);
  revalidatePath("/vistorias/"+id);
}
export async function searchInspectionProperties(term:string) {
  await requireUser(inspectionManagers);
  const parsed=z.string().trim().max(120).safeParse(term);
  if(!parsed.success || parsed.data.length<2) return [];
  return (await searchNovabaseProperties(parsed.data,30)).map(p=>({id:p.id,code:p.code,address:p.address}));
}
export async function previousInspections(propertyId:string) {
  await requireUser(inspectionManagers);
  if(!z.uuid().safeParse(propertyId).success) return [];
  return getDatabase().inspection.findMany({where:{propertyId,status:"FINALIZADA"},
    select:{id:true,protocol:true,type:true},orderBy:{createdAt:"desc"},take:50});
}
export async function requestInspection(_:ActionFeedback,form:FormData):Promise<ActionFeedback> {
  const actor=await requireUser(inspectionManagers);
  const input=requestSchema.safeParse({...Object.fromEntries(form),priority:form.get("priority")==="on"});
  if(!input.success) return {error:"Confira os dados da solicitação."};
  let id:string;
  try {
    id=await getDatabase().$transaction(async tx=>{
      const visit=await createInspection(tx,actor,input.data);
      const contractId=form.get("contractId");
      if(contractId){
        if(!z.uuid().safeParse(contractId).success)throw new OperationError("Pedido inválido.");
        const r=await tx.contractTask.findUniqueOrThrow({where:{id:String(contractId)}});
        await linkInspection(tx,r,actor,visit.id);
      }
      return visit.id;
    });
    if(form.get("contractId"))revalidatePath("/contratos","layout");
  } catch(e){return actionError(e);}
  refresh(id);
  redirect("/vistorias/"+id);
}
export async function updateInspection(_:ActionFeedback,form:FormData):Promise<ActionFeedback> {
  const actor=await requireUser(inspectionRoles);
  const input=changeSchema.safeParse(Object.fromEntries(form));
  if(!input.success) return {error:"Confira os dados da ação."};
  try {
    await getDatabase().$transaction(tx=>changeInspection(tx,actor,input.data));
    refresh(input.data.id);
    return {success:"Vistoria atualizada."};
  } catch(e){return actionError(e);}
}
export async function changeInspectionNotice(_:ActionFeedback,form:FormData):Promise<ActionFeedback> {
  const actor=await requireUser(inspectionRoles);
  const id=z.uuid().safeParse(form.get("id"));
  const intent=z.enum(["read","prepare","release","sent"]).safeParse(form.get("intent"));
  if(!id.success || !intent.success) return {error:"Aviso indisponível."};
  try {
    await getDatabase().$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM novo_gestor."InspectionNotice" WHERE id=${id.data}::uuid FOR UPDATE`;
      const n=await tx.inspectionNotice.findUnique({where:{id:id.data},include:{event:{include:{inspection:true}}}});
      if(!n || actor.role==="VISTORIADOR" && n.event.inspection.inspectorId!==actor.id)
        throw new OperationError("Aviso indisponível.");
      if(intent.data==="read") {
        if(n.recipientId!==actor.id || n.recipientRole!==actor.role) throw new OperationError("Aviso indisponível.");
        await tx.inspectionNotice.update({where:{id:n.id},data:{readAt:new Date()}});
      } else {
        if(!assignmentRoles.includes(actor.role) || n.sentAt || n.supersededAt)
          throw new OperationError("Este envio está indisponível ou foi substituído.");
        const scope="inspection-notice:"+n.id;
        const record=await tx.noticeSettings.findUnique({where:{scope}});
        const reservation=z.object({actor:z.string(),expires:z.number()}).safeParse(record?.config);
        const active=reservation.success && reservation.data.expires>Date.now()?reservation.data:null;
        if(active && active.actor!==actor.id) throw new OperationError("Outro integrante está preparando este envio.");
        if(intent.data==="prepare") {
          const config={actor:actor.id,expires:Date.now()+600000};
          await tx.noticeSettings.upsert({where:{scope},create:{scope,config},update:{config}});
        } else {
          if(!active || active.actor!==actor.id) throw new OperationError("Prepare a mensagem antes de confirmar ou liberar.");
          if(intent.data==="sent") await tx.inspectionNotice.update({where:{id:n.id},data:{sentAt:new Date(),sentById:actor.id}});
          await tx.noticeSettings.deleteMany({where:{scope}});
        }
      }
    });
    revalidatePath("/vistorias/avisos"); revalidatePath("/notificacoes");
    return {success:intent.data==="sent"?"Envio confirmado manualmente.":intent.data==="read"?"Aviso marcado como lido.":"Preparação atualizada."};
  } catch(e){return actionError(e);}
}
