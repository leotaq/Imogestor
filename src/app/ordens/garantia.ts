"use server";

import { manageClaim } from "@/lib/warranty-service";
import { requireIntakeManager } from "@/lib/internal-orders";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { managementRoles } from "@/lib/roles";
import { ticketId } from "@/lib/ticket-validation";
import { actionError, lockedTicket, OperationError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";
import { warrantyMatches } from "@/lib/warranty";

const review=z.object({
  id:ticketId, key:z.string().min(1).max(300), intent:z.enum(["review","reopen"]),
  note:z.string().trim().max(500).default(""),
});

export async function reviewWarranty(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser(managementRoles);
  const parsed=review.safeParse(Object.fromEntries(form));
  if (!parsed.success) return {error:"Confira os dados e o limite de 500 caracteres."};
  const {id,key,intent,note}=parsed.data;
  try {
    const success=await getDatabase().$transaction(async tx=>{
      const ticket=await lockedTicket(tx,user,id);
      if (ticket.status==="NOVO_CHAMADO") await requireIntakeManager(tx,id,user.id);
      const item=(await warrantyMatches([id],tx)).get(id)?.find(w=>w.key===key);
      const done=intent==="review";
      if (!item || item.reviewed===done) throw new OperationError("A garantia ou a ordem mudou. Atualize a página.");
      const update={done,actorId:user.id};
      await tx.noticeFlag.upsert({where:{scope_key:{scope:"team",key}},create:{scope:"team",key,...update},update});
      const action=done?"Garantia conferida":"Conferência de garantia reaberta";
      await tx.ticketLog.create({data:{ticketId:id,userId:user.id, actorRole: user.role,isInternal:true,action,
        details:item.protocol+(note?" · "+note:"")}});
      return action;
    });
    refreshTicket(id);
    revalidatePath("/notificacoes");
    return {success};
  }catch(error){return actionError(error);}
}

const target={id:ticketId,version:z.iso.datetime()};
const claimSchema=z.discriminatedUnion("intent",[
  z.object({...target,intent:z.literal("activate"),key:review.shape.key,confirmed:z.literal("on")}),
  z.object({...target,intent:z.literal("schedule"),date:z.iso.date()}),
  z.object({...target,intent:z.literal("finish"),validated:z.literal("on")}),
]);

export async function warrantyAction(_:ActionFeedback,form:FormData):Promise<ActionFeedback> {
  const user=await requireUser(["GESTOR_PATRIMONIAL"]);
  const parsed=claimSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return {error:"Confira os dados da garantia."};
  try {
    const success=await getDatabase().$transaction(tx=>manageClaim(tx,user,parsed.data));
    refreshTicket(parsed.data.id);
    revalidatePath("/notificacoes");
    revalidatePath("/ordens/"+parsed.data.id+"/comunicacao");
    return {success};
  } catch(error) { return actionError(error); }
}
