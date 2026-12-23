import { roleScope } from "@/lib/roles";
import type { Prisma } from "@/generated/prisma/client";
import { getNovabasePerson } from "./novabase-catalog";
import { checkRepair } from "./owner-repair";
import { lockedTicket, OperationError } from "./ticket-write";
import type { Actor } from "./ticket-policy";
import { parseSaoPauloDate, saoPauloDateInput, shortDate } from "./tickets";
import { warrantyMatches, warrantyClaims } from "./warranty";

export type ClaimInput = {id:string; version:string} & (
  {intent:"activate"; key:string; confirmed:"on"} | {intent:"schedule"; date:string} | {intent:"finish"}
);

export async function manageClaim(tx:Prisma.TransactionClient,user:Actor,input:ClaimInput) {
  const {id,intent}=input;
  const ticket=await lockedTicket(tx,user,id);
  const assignment=await tx.ticketAssignment.findUnique({where:{ticketId:id}});
  if (user.role!=="GESTOR_PATRIMONIAL" || assignment?.managerId!==user.id)
    throw new OperationError("Somente o gestor patrimonial responsável pode conduzir a garantia.");
  if (ticket.updatedAt.toISOString()!==input.version) throw new OperationError("A ordem mudou. Atualize a página.");
  const claim=(await warrantyClaims([id],tx)).get(id);
  const now=new Date();
  let data:Prisma.TicketUncheckedUpdateInput;
  let action:string,details:string;
  if (intent==="activate") {
    await checkRepair(tx,id,true);
    const match=(await warrantyMatches([id],tx)).get(id)?.find(w=>w.key===input.key);
    if (claim || !match?.reviewed || input.confirmed!=="on")
      throw new OperationError("Confira a vigência da garantia e confirme a cobertura com o prestador.");
    const provider=await tx.user.findFirst({where:{id:match.providerId,...roleScope(["PRESTADOR"]),active:true}});
    const person=provider?.sourcePersonId ? await getNovabasePerson(provider.sourcePersonId,tx) : null;
    if (!provider || (provider.sourcePersonId && !person?.active)) throw new OperationError("O prestador original está indisponível.");
    if (ticket.paymentPaidAt || await tx.quote.findFirst({where:{ticketId:id,status:{in:["APROVADO","ENVIADO_PROPRIETARIO"]}}}))
      throw new OperationError("A ordem já tem pagamento ou proposta em aprovação.");
    await tx.ticketAssignment.update({where:{ticketId:id},data:{unread:false}});
    await tx.warrantyClaim.create({data:{ticketId:id,quoteId:match.quote}});
    await tx.quote.updateMany({where:{ticketId:id,status:"PENDENTE"},data:{status:"RECUSADO"}});
    data={assignedProviderId:provider.id,status:"APROVADO_AGENDAMENTO",approvalToken:null,approvalExpiresAt:null,
      approvalRecipient:null,paymentPayer:null,paymentDocument:null,scheduledAt:null,scheduledStartAt:null,scheduledEndAt:null};
    action="Garantia acionada";
    details=match.protocol+" · "+(person?.name ?? provider.name)+" · Reparo sem custo adicional. Aguardando agendamento.";
  } else {
    if (!claim || claim.providerId!==ticket.assignedProviderId) throw new OperationError("Garantia indisponível.");
    if (intent==="schedule") {
      const date=parseSaoPauloDate(input.date);
      if (ticket.status!=="APROVADO_AGENDAMENTO" || !date || input.date<saoPauloDateInput(now))
        throw new OperationError("Escolha hoje ou uma data futura para a visita.");
      data={scheduledStartAt:date,scheduledEndAt:date};
      action="Visita em garantia agendada";
      details=claim.protocol+" · "+shortDate.format(date);
    } else {
      if (ticket.status!=="CONCLUIDO_VALIDACAO") throw new OperationError("Aguarde a conclusão pelo prestador.");
      data={status:"FINALIZADO",finalizedAt:now};
      action="Reparo em garantia validado";
      details=claim.protocol+" · Reparo concluído sem custo adicional.";
    }
  }
  await tx.ticket.update({where:{id},data:{...data,logs:{create:{action,details,userId:user.id, actorRole: user.role,isInternal:false}}}});
  return action;
}
