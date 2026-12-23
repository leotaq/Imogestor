"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/access";
import { assignmentRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { actions } from "@/lib/performance";
import { ticketId } from "@/lib/ticket-validation";
import { actionError,lockedTicket,OperationError,type ActionFeedback } from "@/lib/ticket-write";
import { warrantyClaims } from "@/lib/warranty";

export async function linkRepeat(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser(assignmentRoles);
  const id=ticketId.safeParse(form.get("id"));
  const protocol=String(form.get("protocol")??"").trim().toUpperCase();
  const remove=form.get("intent")==="remove";
  if(!id.success || (!remove && (!protocol || protocol.length>100))) return {error:"Confira o protocolo."};
  try{
    await getDatabase().$transaction(async tx=>{
      const t=await lockedTicket(tx,user,id.data);
      if(t.status==="CANCELADO" || (await warrantyClaims([t.id],tx)).has(t.id)) throw new OperationError("Ordem indisponível para vínculo manual.");
      const latest=await tx.ticketLog.findFirst({where:{ticketId:t.id,action:{in:[actions.repeat,actions.undo]}},orderBy:[{createdAt:"desc"},{id:"desc"}]});
      if((latest?.action===actions.repeat)!==remove || (latest?.id??"")!==form.get("revision")) throw new OperationError("O vínculo mudou. Atualize a página.");
      if(!remove){
        const property=t.sourcePropertyId?{sourcePropertyId:t.sourcePropertyId}:t.propertyId?{propertyId:t.propertyId,sourcePropertyId:null}:null;
        if(!property || !await tx.ticket.findFirst({where:{...property,protocol,deletedAt:null,status:"FINALIZADO",id:{not:t.id},finalizedAt:{lte:t.createdAt}},select:{id:true}}))
          throw new OperationError("Use uma ordem do mesmo imóvel finalizada antes desta abertura.");
      }
      await tx.ticketLog.create({data:{ticketId:t.id,userId:user.id, actorRole: user.role,isInternal:true,action:remove?actions.undo:actions.repeat,details:remove?latest!.details:protocol}});
    });
    revalidatePath("/indicadores");
    revalidatePath("/ordens/"+id.data);
    return {success:remove?"Vínculo removido.":"Reincidência registrada."};
  }catch(e){return actionError(e);}
}
