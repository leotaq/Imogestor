"use server";

import { isExecutive } from "@/lib/roles";
import { sharedContacts } from "@/lib/participants";
import { internalOrders } from "@/lib/internal-orders";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { assignmentRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { ticketId } from "@/lib/ticket-validation";
import { whatsappPhoneSchema } from "@/lib/credentials";
import { lockTicket, OperationError, actionError, refreshTicket, type ActionFeedback } from "@/lib/ticket-write";
import { approvalTokenSchema, tokenHash } from "@/lib/approval";
import { noticeFeed } from "@/lib/notices";
import { getProviderInvitations } from "@/lib/provider-invitations";
import { modelRevision } from "@/lib/message-revisions";
import { decisionReasons, reviewScope, taskScope, templates, templateScope, validTemplate, templateNames } from "@/lib/messages";

const schema = z.object({
  id:ticketId, version:z.iso.datetime(), key:z.string().max(300),
  op:z.enum(["prepare","sent","later","dismiss","release","failed"]),
  recipient:z.string().trim().max(120).refine(name=>!/[\r\n/]/.test(name)), phone:z.string().max(40), text:z.string().trim().max(3000),
  model:z.enum(Object.keys(templates) as (keyof typeof templates)[]),
  reason:z.string().max(60).optional(), revision:z.string().max(24).optional(),
  verified:z.boolean().optional(), link:z.string().max(500), attempt:z.uuid().optional(),
});
export type Preparation = ActionFeedback & { attempt?:string; text?:string; phone?:string; demo?:boolean };

export async function messageAction(raw: unknown): Promise<Preparation> {
  const actor = await requireUser(assignmentRoles);
  const result = schema.safeParse(raw);
  if (!result.success) return {error:"Confira os dados e o limite de 3.000 caracteres."};
  const {id,key,op,recipient,model,text,version,link,attempt}=result.data;
  const manual = key === "manual";
  if (op==="dismiss" && !isExecutive(actor.role)) return {error:"Somente administradores podem dispensar."};
  if (manual && (["invite","approval"].includes(model) || op==="dismiss" || op==="later")) return {error:"Escolha a pendência correspondente."};
  if ((op==="later" || op==="dismiss") && !decisionReasons[op].includes(result.data.reason??""))
    return {error:"Selecione um motivo para registrar a decisão."};
  const phone=whatsappPhoneSchema.safeParse(result.data.phone);
  try {
    let target="";
    let automatic=false;
    if (!manual && (op==="prepare" || op==="sent" || op==="later" || op==="dismiss")) {
      const n=(await noticeFeed(actor,id,true))?.notices.find(n=>n.kind==="whatsapp" && n.key===key);
      if (!n || n.template!==model) return {error:"Pendência desatualizada. Recarregue a ordem."};
      automatic=!!(n.claimProtocol || n.reviewReturn || n.participantId);
      if (op==="prepare" && (n.claimProtocol || n.reviewReturn || n.template==="document")) {
        const order=await getDatabase().ticket.findUnique({where:{id},select:{assignedProvider:{select:{phone:true}}}});
        const registered=order?.assignedProvider?.phone;
        if (registered && whatsappPhoneSchema.safeParse(registered).data!==phone.data)
          return {error:"Confira o WhatsApp do prestador responsável."};
      }
      if (op==="prepare" && n.participantId) {
        const participant=(await internalOrders([id])).get(id)?.participants.find(p=>p.id===n.participantId);
        if (!participant || participant.phone!==phone.data || participant.name!==recipient) return {error:"Confira o número na lista de participantes da ordem."};
      }
      if (op==="prepare" && model==="invite") {
        const {invitations}=await getProviderInvitations(id,n.protocol);
        const invite=invitations.find(i=>key.endsWith(":"+i.id));
        if (!invite?.link || invite.hasQuote) return {error:"Convite encerrado ou respondido."};
        if (invite.whatsapp && phone.data!=="+"+invite.whatsapp) return {error:"O número difere do cadastro do prestador."};
        target=invite.link;
      }
    }
    const db=getDatabase();
    const response = await db.$transaction(async tx=>{
      await lockTicket(tx,id);
      const ticket=await tx.ticket.findFirst({where:{id,deletedAt:null},select:{status:true,updatedAt:true,approvalToken:true,approvalExpiresAt:true}});
      if (!ticket) throw new OperationError("Ordem indisponível.");
      if(ticket.status==="CANCELADO" || await tx.noticeSettings.findUnique({where:{scope:reviewScope(id)}}))
        throw new OperationError("Comunicação suspensa. Atualize a página e confira a ordem.");
      const scope=taskScope(manual ? "manual:"+id+":"+actor.id : key);
      if (!manual && !key.startsWith(id+":whatsapp:")) throw new OperationError("Pendência inválida.");
      const lock=await tx.noticeSettings.findUnique({where:{scope}});
      const state=lock?.config as {actor?:string; expires?:number; attempt?:string; summary?:string} | undefined;
      const flag=manual ? null : await tx.noticeFlag.findUnique({where:{scope_key:{scope:"team",key}}});
      if (flag?.done) throw new OperationError("Esta pendência já foi encerrada. Atualize a página.");
      if (state?.expires && state.expires>Date.now() && state.actor!==actor.id) throw new OperationError("Outro funcionário está preparando este envio. Aguarde ou atualize a página.");
      if (op==="sent" && (!state?.expires || state.expires<=Date.now()))
        throw new OperationError("A reserva expirou. Confira o histórico e revise a mensagem antes de confirmar.");
      if (op==="sent" && ticket.updatedAt.toISOString()!==version)
        throw new OperationError("A ordem mudou. Confira a pendência antes de confirmar.");
      let revision="";
      if(op==="prepare" || op==="later" || op==="dismiss"){
        if(ticket.updatedAt.toISOString()!==version) throw new OperationError("A ordem mudou. Recarregue a página.");
        const settings=await tx.noticeSettings.findUnique({where:{scope:templateScope}});
        const source=(settings?.config as Partial<typeof templates> | undefined)?.[model] ?? templates[model];
        revision=modelRevision(model,source);
        if(automatic || (manual && model==="custom" && result.data.revision==="automatico")) revision="ordem v1";
        else if(result.data.revision && result.data.revision!==revision) throw new OperationError("O modelo mudou. Atualize a página antes de prosseguir.");
      }
      if (op==="prepare") {

        if (!phone.success || !recipient || !text) throw new OperationError("Informe nome, telefone válido com DDD e mensagem.");
        if (/\/(aprovar|convites|reparo)\//i.test(text)) throw new OperationError("Use o campo de link individual. Não inclua links de acesso no texto.");
        const internal=(await internalOrders([id],tx)).get(id);
        const contacts=await tx.ticket.findUniqueOrThrow({where:{id},select:{
          requesterName:true,requesterContact:true,property:{select:{owner:{select:{phone:true,name:true}}}},
          assignedProvider:{select:{name:true,phone:true}},
        }});
        const people=internal?.participants ?? [
          {name:contacts.requesterName??"",phone:contacts.requesterContact??""},
          {name:contacts.property?.owner.name??"",phone:contacts.property?.owner.phone??""},
          {name:contacts.assignedProvider?.name??"",phone:contacts.assignedProvider?.phone??""},
        ];
        const shared=sharedContacts(people,phone.data);
        if (shared.length && (!result.data.verified || !shared.some(p=>p.name===recipient)))
          throw new OperationError("Confira o nome e confirme a identidade do destinatário deste WhatsApp compartilhado.");
        if (model==="invite") {
          const invitationId=key.split(":").at(-1);
          const invite=await tx.quoteInvite.findFirst({where:{ticketId:id,invitationId},select:{providerId:true}});
          if (!invite || ticket.status!=="EM_COTACAO" || await tx.quote.count({where:{ticketId:id,providerId:invite.providerId,status:{not:"RECUSADO"}}})) throw new OperationError("Convite indisponível.");
        }
        if (model==="approval") {
          const value=URL.parse(link);
          const origin=URL.parse(process.env.PUBLIC_APP_URL || process.env.AUTH_URL || "");
          const token=approvalTokenSchema.safeParse(value?.pathname.split("/").at(-1));
          if (!value || !origin || value.origin!==origin.origin || !token.success || value.pathname!=="/aprovar/"+token.data ||
              ticket.status!=="AGUARDANDO_APROVACAO" || !ticket.approvalExpiresAt || ticket.approvalExpiresAt<=new Date() ||
              ticket.approvalToken!==tokenHash(token.data)) throw new OperationError("Cole o link vigente desta ordem. Se necessário, gere outro na seção Orçamentos.");
          target=origin.origin+value.pathname;
        }
        const nonce=randomUUID();
        const config={actor:actor.id,attempt:nonce,expires:Date.now()+600000,
          summary:templateNames[model]+" · "+recipient+" · final "+phone.data.slice(-4)+(shared.length?" · Destinatário conferido":"")+" · Modelo "+revision};
        await tx.noticeSettings.upsert({where:{scope},create:{scope,config},update:{config}});
        return {attempt:nonce,phone:phone.data,text:text+(target ? "\n\n"+target : ""),demo:process.env.WHATSAPP_DEMO==="1"};
      }
      if ((op==="sent" || op==="release" || op==="failed" || (op==="later" && attempt)) && (!attempt || state?.attempt!==attempt || state.actor!==actor.id)) {
        throw new OperationError("Esta preparação foi substituída. Confira o histórico antes de continuar.");
      }
      const config=op==="later" ? {until:Date.now()+86400000} : {};
      await tx.noticeSettings.upsert({where:{scope},create:{scope,config},update:{config}});
      if (op==="release") return {success:"Preparação liberada."};
      if (op==="failed") {
        await tx.ticketLog.create({data:{ticketId:id,userId:actor.id, actorRole: actor.role,isInternal:true,action:"Falha ao abrir WhatsApp",details:"Preparação liberada sem confirmação de envio."}});
        return {success:"Falha registrada. Nenhum envio confirmado."};
      }
      if (!manual && op!=="later") {
        const data={done:true,dismissed:op==="dismiss",actorId:actor.id};
        await tx.noticeFlag.upsert({where:{scope_key:{scope:"team",key}},create:{scope:"team",key,...data},update:data});
      }
      const action=op==="sent" ? "WhatsApp · envio confirmado manualmente" : op==="later" ? "WhatsApp · adiado por 24 horas" : "WhatsApp · dispensado";
      await tx.ticketLog.create({data:{ticketId:id,userId:actor.id, actorRole: actor.role,action,isInternal:true,details:op==="sent" ? state!.summary! : templateNames[model]+" · "+recipient+" · "+result.data.reason+" · Modelo "+revision}});
      return {success:action};
    });
    if (op!=="prepare") {
      refreshTicket(id);
      revalidatePath("/notificacoes");
      revalidatePath("/ordens/"+id+"/comunicacao");
    }
    return response;
  } catch(error) { return actionError(error); }
}

export async function saveTemplate(_:ActionFeedback, form:FormData):Promise<ActionFeedback>{
  await requireUser(["ADMIN"]);
  const config=Object.fromEntries(Object.keys(templates).map(k=>[k,String(form.get(k)??"").trim()]));
  if (!Object.values(config).every(validTemplate)) return {error:"Preencha todos os modelos. Use as variáveis indicadas e não inclua links individuais."};
  await getDatabase().noticeSettings.upsert({where:{scope:templateScope},create:{scope:templateScope,config},update:{config}});
  revalidatePath("/notificacoes/modelos");
  revalidatePath("/ordens/[id]/comunicacao","page");
  return {success:"Modelos atualizados para a equipe."};
}

export async function resumeMessages(_:ActionFeedback,form:FormData):Promise<ActionFeedback>{
  const user=await requireUser(assignmentRoles);
  const parsed=ticketId.safeParse(form.get("id"));
  if(!parsed.success || form.get("checked")!=="on") return {error:"Confira os contatos e links antes de retomar."};
  const id=parsed.data;
  try {
    await getDatabase().$transaction(async tx=>{
      await lockTicket(tx,id);
      const ticket=await tx.ticket.findFirst({where:{id,deletedAt:null,status:{not:"CANCELADO"}}});
      if(!ticket || ticket.updatedAt.toISOString()!==form.get("version")) throw new OperationError("A ordem mudou. Atualize a página.");
      const removed=await tx.noticeSettings.deleteMany({where:{scope:reviewScope(id)}});
      if(!removed.count) throw new OperationError("A conferência já foi realizada.");
      await tx.ticket.update({where:{id},data:{logs:{create:{
        userId:user.id, actorRole: user.role,isInternal:true,action:"Comunicação retomada",details:"Destinatários e links conferidos após restauração.",
      }}}});
    });
    refreshTicket(id);
    revalidatePath("/notificacoes");
    revalidatePath("/ordens/"+id+"/comunicacao");
    return {success:"Comunicação retomada."};
  }catch(error){return actionError(error);}
}
