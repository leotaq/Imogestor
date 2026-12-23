"use server";

import { isExecutive } from "@/lib/roles";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { ticketId } from "@/lib/ticket-validation";
import { managementRoles } from "@/lib/roles";
import { reviewLabels, reviewOptions } from "@/lib/review-rules";
import { actionError, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";

const input=z.object({id:ticketId,revision:z.union([z.uuid(),z.literal("")]),
  phase:z.enum(["open","return","reported","resolved","declined"]),note:z.string().trim().min(10).max(1500)});
export async function technicalReview(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser([...managementRoles,"SOLICITANTE","PROPRIETARIO","PRESTADOR"]);
  const data=input.safeParse(Object.fromEntries(form));
  if(!data.success) return {error:"Escolha uma ação e escreva de 10 a 1.500 caracteres."};
  const {id,phase,note,revision}=data.data;
  try {
    await getDatabase().$transaction(async tx=>{
      const t=await lockedTicket(tx,user,id);
      if(!["CONCLUIDO_VALIDACAO","FINALIZADO"].includes(t.status)) throw new OperationError("Aguarde a conclusão do serviço.");
      const old=await tx.technicalReview.findUnique({where:{ticketId:id}});
      if((old?.revision??"")!==revision) throw new OperationError("A revisão mudou. Atualize a página.");
      const assignment=await tx.ticketAssignment.findUnique({where:{ticketId:id}});
      const manage=isExecutive(user.role) || user.role==="GESTOR_PATRIMONIAL" && assignment?.managerId===user.id;
      const provider=user.role==="PRESTADOR" && t.assignedProviderId===user.id;
      if(!reviewOptions(old?.phase,user.role!=="PRESTADOR",manage,provider,!!t.assignedProviderId).includes(phase))
        throw new OperationError("Ação indisponível para este perfil ou etapa.");
      const change={phase,revision:randomUUID(),...(phase==="open"?{reason:note,openedAt:new Date(),outcome:null}:{outcome:note})};
      await tx.technicalReview.upsert({where:{ticketId:id},create:{ticketId:id,reason:note,...change},update:change});
      await tx.ticketLog.create({data:{ticketId:id,userId:user.id, actorRole: user.role,action:reviewLabels[phase],details:note,isInternal:true}});
      await tx.ticket.update({where:{id},data:{updatedAt:new Date()}});
    });
    refreshTicket(id);
    revalidatePath("/notificacoes");
    revalidatePath("/ordens/"+id+"/comunicacao");
    return {success:reviewLabels[phase]};
  }catch(error){return actionError(error);}
}
