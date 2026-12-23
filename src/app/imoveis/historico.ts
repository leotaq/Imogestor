"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { actionError, OperationError, lockTicket, type ActionFeedback } from "@/lib/ticket-write";
import { checkEvent, propertyEvent } from "@/lib/property-events";
import { saoPauloDateInput } from "@/lib/tickets";

export async function registerEvent(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser(managementRoles);
  const parsed=propertyEvent.safeParse(Object.fromEntries(form));
  if(!parsed.success) return {error:"Confira a data e a descrição de 5 a 1.200 caracteres."};
  const error=checkEvent(parsed.data,saoPauloDateInput(new Date()));
  if(error) return {error};
  const {id,propertyId,kind,occurredOn,description,room,protocol,resolvesId}=parsed.data;
  try {
    await getDatabase().$transaction(async tx=>{
      if(!(await getNovabaseProperties([propertyId],tx)).length) throw new OperationError("Imóvel indisponível.");
      const parent=resolvesId ? await tx.propertyEvent.findFirst({where:{id:resolvesId,propertyId,kind:"divergencia"}}) : null;
      if(resolvesId && (!parent || parent.occurredOn>occurredOn))
        throw new OperationError("Confira a divergência e a data da solução.");
      let ticketId=parent?.ticketId ?? null;
      if(protocol || ticketId){
        const ticket=await tx.ticket.findFirst({where:{sourcePropertyId:propertyId,deletedAt:null,...(protocol?{protocol}:{id:ticketId!})},select:{id:true}});
        if(!ticket) throw new OperationError("Informe uma ordem disponível deste imóvel.");
        if(parent?.ticketId && parent.ticketId!==ticket.id) throw new OperationError("Use a ordem vinculada à divergência.");
        await lockTicket(tx,ticket.id);
        const current=await tx.ticket.findFirst({where:{sourcePropertyId:propertyId,deletedAt:null,id:ticket.id}});
        if(!current) throw new OperationError("A ordem mudou. Confira o imóvel.");
        if(parent && current.status!=="FINALIZADO") throw new OperationError("Finalize a ordem vinculada antes de registrar a solução.");
        ticketId=ticket.id;
      }
      await tx.propertyEvent.create({data:{id,propertyId,kind,occurredOn,room:parent?.room ?? room,description,
        ticketId,authorId:user.id,authorRole:user.role,resolvesId:resolvesId||null}});
    });
  } catch(e){
    if(e && typeof e==="object" && "code" in e && e.code==="P2002") return {error:"Registro já salvo. Atualize a ficha."};
    return actionError(e);
  }
  revalidatePath("/imoveis/"+propertyId);
  return {success:resolvesId?"Divergência resolvida.":"Registro adicionado ao histórico."};
}
