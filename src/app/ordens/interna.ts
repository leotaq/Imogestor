"use server";

import { executives } from "@/lib/roles";
import { serviceHours } from "@/lib/sla";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { activeManagers } from "@/lib/assignments";
import { getDatabase } from "@/lib/db";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { participantsSchema, storedParticipants } from "@/lib/participants";
import { managementRoles } from "@/lib/roles";
import { createTicketSchema, ticketId } from "@/lib/ticket-validation";
import { actionError, lockedTicket, nextProtocol, OperationError, refreshTicket, saveMedia, type ActionFeedback } from "@/lib/ticket-write";
import { closedStatuses } from "@/lib/tickets";

const intake=createTicketSchema.pick({category:true,urgency:true,description:true}).extend({propertyId:z.uuid(),managerId:ticketId});
function people(form:FormData){
  const phones=form.getAll("phone"),labels=form.getAll("label");
  const parsed=participantsSchema.safeParse(form.getAll("name").map((name,i)=>({name,phone:phones[i],label:labels[i]})));
  if (!parsed.success) throw new OperationError("Confira os nomes e números com DDD. Não repita a mesma pessoa no mesmo WhatsApp.");
  if (new Set(parsed.data.map(p=>p.phone)).size < parsed.data.length && form.get("sharedPhone")!=="on")
    throw new OperationError("Confirme que pessoas diferentes compartilham o WhatsApp.");
  return parsed.data;
}

export async function createInternal(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser(["GESTOR",...executives]);
  const input=intake.safeParse(Object.fromEntries(form));
  if (!input.success) return {error:"Confira imóvel, gestor patrimonial, categoria e descrição de 15 a 4.000 caracteres."};
  const {propertyId,managerId,category,urgency,description}=input.data;
  let id:string;
  try {
    const participants=people(form).map(p=>({...p,id:randomUUID()}));
    id=await saveMedia(form,files=>getDatabase().$transaction(async tx=>{
      const [property]=await getNovabaseProperties([propertyId],tx);
      const [manager]=await activeManagers(tx,[managerId]);
      if (!property || !manager) throw new OperationError("O imóvel ou gestor selecionado está indisponível.");
      const now=new Date();
      const ticket=await tx.ticket.create({data:{
        protocol:await nextProtocol(tx,now),sourcePropertyId:property.id,requesterId:user.id,
        description,category,urgency,slaDeadline:new Date(now.getTime()+(await serviceHours(tx))[urgency]*3600000),
        assignment:{create:{managerId,unread:true,revision:randomUUID()}},
        internalOrder:{create:{participants}},
        media:{create:files.map(f=>({...f,stage:"ABERTURA",uploadedById:user.id}))},
        logs:{create:{action:"Ordem interna aberta",userId:user.id, actorRole: user.role,isInternal:true,
          details:"Encaminhada para triagem de "+manager.name+" · "+participants.length+" contato(s) para WhatsApp."}},
      },select:{id:true}});
      return ticket.id;
    }));
  }catch(error){return actionError(error);}
  refreshTicket(id);
  revalidatePath("/notificacoes");
  redirect("/ordens/"+id);
}

export async function updateParticipants(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser(managementRoles);
  const id=ticketId.safeParse(form.get("id"));
  if (!id.success) return {error:"Ordem indisponível."};
  try{
    const rows=people(form);
    await getDatabase().$transaction(async tx=>{
      const ticket=await lockedTicket(tx,user,id.data);
      const old=await tx.internalOrder.findUnique({where:{ticketId:ticket.id}});
      if(!old || closedStatuses.includes(ticket.status) || old.revision!==form.get("revision")) throw new OperationError("A ordem mudou. Atualize a página.");
      const existing=storedParticipants.parse(old.participants);
      const participants=rows.map(p=>({...p,id:existing.find(x=>x.phone===p.phone && x.label===p.label && x.name===p.name)?.id??randomUUID()}));
      await tx.internalOrder.update({where:{ticketId:ticket.id},data:{revision:randomUUID(),participants}});
      await tx.ticket.update({where:{id:ticket.id},data:{updatedAt:new Date(),logs:{create:{
        userId:user.id, actorRole: user.role,isInternal:true,action:"Participantes do WhatsApp atualizados",details:participants.length+" contato(s) selecionado(s).",
      }}}});
    });
    refreshTicket(id.data);
    revalidatePath("/notificacoes");
    revalidatePath("/ordens/"+id.data+"/comunicacao");
    return {success:"Participantes atualizados."};
  }catch(error){return actionError(error);}
}
