"use server";
import { isExecutive, executives } from "@/lib/roles";
import { saoPauloDateInput } from "@/lib/tickets";
import { warrantyClaims } from "@/lib/warranty";
import { visitPeriod,visitTime } from "@/lib/visits";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { defaultsSchema, hoursSchema, slaScope } from "@/lib/sla";
import { dateTime, closedStatuses } from "@/lib/tickets";
import { ticketId } from "@/lib/ticket-validation";
import { actionError, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";

export async function saveDefaults(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  await requireUser(["ADMIN"]);
  const parsed=defaultsSchema.safeParse(Object.fromEntries(form));
  if(!parsed.success) return {error:"Use horas inteiras de 1 a 8.760. Urgências maiores devem ter prazo igual ou menor."};
  const config=parsed.data;
  await getDatabase().noticeSettings.upsert({where:{scope:slaScope},create:{scope:slaScope,config},update:{config}});
  revalidatePath("/ordens/nova");
  revalidatePath("/notificacoes/prazos");
  return {success:"Prazos salvos. As ordens abertas mantêm seus vencimentos."};
}

export async function adjustDeadline(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser([...executives,"GESTOR_PATRIMONIAL"]);
  const id=ticketId.safeParse(form.get("id"));
  const hours=hoursSchema.safeParse(form.get("hours"));
  const reason=String(form.get("reason")??"").trim();
  if(!id.success || !hours.success || reason.length<10 || reason.length>500)
    return {error:"Informe o prazo em horas e uma justificativa de 10 a 500 caracteres."};
  try {
    await getDatabase().$transaction(async tx=>{
      const ticket=await lockedTicket(tx,user,id.data);
      const assignment=await tx.ticketAssignment.findUnique({where:{ticketId:id.data}});
      if(!isExecutive(user.role) && assignment?.managerId!==user.id) throw new OperationError("Somente o gestor responsável ou o administrador pode ajustar o prazo.");
      if(closedStatuses.includes(ticket.status) || ticket.status==="CONCLUIDO_VALIDACAO" || ticket.updatedAt.toISOString()!==form.get("version"))
        throw new OperationError("A ordem mudou ou já foi concluída. Atualize a página.");
      const deadline=new Date(ticket.createdAt.getTime()+hours.data*3600000);
      if(Math.abs(deadline.getTime()-ticket.slaDeadline.getTime())<1000) throw new OperationError("Escolha um prazo diferente do atual.");
      await tx.ticket.update({where:{id:id.data},data:{slaDeadline:deadline,logs:{create:{
        userId:user.id, actorRole: user.role,isInternal:true,action:"Prazo de atendimento ajustado",
        details:dateTime.format(ticket.slaDeadline)+" → "+dateTime.format(deadline)+" · "+reason,
      }}}});
    });
    refreshTicket(id.data);
    revalidatePath("/notificacoes");
    return {success:"Prazo ajustado e registrado no histórico."};
  }catch(error){return actionError(error);}
}

export async function reschedule(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser([...executives,"GESTOR_PATRIMONIAL"]);
  const field=(k:string)=>String(form.get(k)??"").trim();
  const id=ticketId.safeParse(form.get("id"));
  const from=visitTime(field("start"),field("from")),to=visitTime(field("end"),field("to"));
  if(!id.success || !from || !to || !!field("from")!==!!field("to") || to<from ||
    field("start")<saoPauloDateInput(new Date()) || (field("from") && (from.getTime()<=Date.now() || from>=to)))
    return {error:"Escolha um período futuro válido. Preencha ambos os horários ou deixe os dois em branco."};
  if(field("reason").length<10 || field("reason").length>500) return {error:"Justifique a alteração em 10 a 500 caracteres."};
  try{
    await getDatabase().$transaction(async tx=>{
      const ticket=await lockedTicket(tx,user,id.data);
      const assignment=await tx.ticketAssignment.findUnique({where:{ticketId:id.data}});
      if(!isExecutive(user.role) && assignment?.managerId!==user.id) throw new OperationError("Apenas o administrador ou o gestor responsável pode reagendar.");
      if(ticket.status!=="APROVADO_AGENDAMENTO" || !ticket.assignedProviderId || ticket.updatedAt.toISOString()!==field("version") || (await warrantyClaims([id.data],tx)).has(id.data))
        throw new OperationError("Atualize a ordem e confira a etapa e o prestador.");
      if(ticket.scheduledStartAt?.getTime()===from.getTime() && ticket.scheduledEndAt?.getTime()===to.getTime())
        throw new OperationError("Escolha uma janela diferente da atual.");
      await tx.ticket.update({where:{id:id.data},data:{scheduledAt:null,scheduledStartAt:from,scheduledEndAt:to,logs:{create:{
        userId:user.id, actorRole: user.role,isInternal:true,action:"Visita reagendada",
        details:visitPeriod(ticket.scheduledStartAt,ticket.scheduledEndAt)+" → "+visitPeriod(from,to)+" · "+field("reason"),
      }}}});
    });
    refreshTicket(id.data);
    revalidatePath("/notificacoes");
    revalidatePath("/ordens/"+id.data+"/comunicacao");
    return {success:"Visita atualizada. Revise os avisos pendentes na comunicação da ordem."};
  }catch(error){return actionError(error);}
}
