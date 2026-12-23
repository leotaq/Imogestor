import { propertyCodeLabel } from "./property-code";
import { modelRevision } from "./message-revisions";
import { keyHolder } from "./participants";
import { phases } from "./repair-rules";
import { internalOrders } from "@/lib/internal-orders";
import { warrantyMatches } from "@/lib/warranty";
import { getAccountNames } from "./novabase-catalog";
import { getDatabase } from "./db";
import { noticeFeed } from "./notices";
import { getTicket } from "./ticket-queries";
import type { Actor } from "./ticket-policy";
import { getProviderInvitations } from "./provider-invitations";
import { visitPeriod } from "./visits";
import { categories, dateTime } from "./tickets";
import { reviewScope, type Recipient, type Task, templates, templateScope, taskScope } from "./messages";

export async function messageTemplates() {
  const record = await getDatabase().noticeSettings.findUnique({ where: { scope: templateScope } });
  return { ...templates, ...(record?.config as Partial<typeof templates>) };
}

export async function communication(user: Actor, id: string, warrantyId?:string) {
  const feed = await noticeFeed(user,id,true);
  if (!feed) return null;
  const ticket = await getTicket(user,id);
  if (!ticket) return null;
  const db = getDatabase();
  const [contacts, { invitations }, models] = await Promise.all([
    db.ticket.findUniqueOrThrow({ where: { id }, select: {
      property: { select: { owner: { select: { name: true, phone: true } } } },
      assignedProvider: { select: { phone: true } },
    } }),
    getProviderInvitations(id,ticket.protocol), messageTemplates(),
  ]);
  const requester: Recipient = { label:"Solicitante", name:ticket.requesterName ?? "", phone:ticket.requesterContact ?? "" };
  const owner: Recipient = { label:"Proprietário", name:contacts.property?.owner.name ?? "", phone:contacts.property?.owner.phone ?? "" };
  const ownerIsRequester=!owner.name && ticket.requesterType==="PROPRIETARIO";
  if (ownerIsRequester) Object.assign(owner,{name:requester.name,phone:requester.phone});
  const provider: Recipient = { label:"Prestador", name:ticket.assignedProvider?.name ?? "", phone:contacts.assignedProvider?.phone ?? "" };
  const participants=(await internalOrders([id])).get(id)?.participants;
  const notices = feed.notices.filter(n=>n.kind==="whatsapp");
  const states = await db.noticeSettings.findMany({where:{scope:{in:notices.map(n=>taskScope(n.key))}}});
  const tasks: Task[] = [];
  for (const n of notices) {
    if (!n.template) continue;
    const state = states.find(s=>s.scope===taskScope(n.key))?.config as { until?:number; actor?:string; expires?:number } | undefined;
    const item: Task = { key:n.key,title:n.title,template:n.template,recipient:requester,
      until:state?.until, busy:n.busy, preparation:n.preparation };
    if (n.template==="invite") {
      const invite = invitations.find(i=>n.key.endsWith(":"+i.id));
      if (!invite?.link || invite.hasQuote) continue;
      item.invite=invite.id;
      item.recipient={label:"Prestador convidado",name:invite.name,phone:invite.whatsapp ? "+"+invite.whatsapp : ""};
    }
    if (n.template==="approval") {
      const name=ticket.approvalRecipient || owner.name;
      item.recipient={label:"Aprovador",name,phone:owner.name===name ? owner.phone : ""};
    }
    if (n.template==="triage" || n.template==="ownerCompletion") item.recipient=owner;
    if (n.template==="visit" || n.template==="payment" || n.template==="document") item.recipient=provider;
    if (n.template==="reminder") {
      const r=await db.ownerRepair.findUnique({where:{ticketId:id},select:{owner:true,phone:true}});
      item.recipient={label:"Proprietário",name:r?.owner??owner.name,phone:r?.phone??owner.phone};
    }
    if(n.reviewReturn){
      item.recipient=provider;
      item.preset="Olá, "+provider.name+"! Precisamos revisar o serviço de "+categories[ticket.category]+" da ordem "+ticket.protocol+". Pode consultar a orientação na ordem e informar sua disponibilidade para o retorno técnico?";
    }
    if (n.claimProtocol) {
      item.recipient=provider;
      item.claim=true;
      item.preset="Olá, "+provider.name+"! Encaminhamos a ordem "+ticket.protocol+" ("+categories[ticket.category]+") para reparo sem custo adicional, conforme a garantia da "+n.claimProtocol+". "+
        (ticket.scheduledStartAt ? "Pode confirmar a visita para "+visitPeriod(ticket.scheduledStartAt,ticket.scheduledEndAt)+"?" : "Qual a sua disponibilidade para a visita?");
    }
    if (n.participantId) {
      const person=participants?.find(p=>p.id===n.participantId);
      if (!person) continue;
      item.recipient=person;
      if (person.label === keyHolder) {
        if (!ticket.scheduledStartAt || !ticket.scheduledEndAt) continue;
        const window = visitPeriod(ticket.scheduledStartAt,ticket.scheduledEndAt);
        item.preset = "Olá, " + person.name + "! A visita da ordem " + ticket.protocol + " está agendada para " + window + ". Você pode confirmar a disponibilidade das chaves e combinar o acesso ao imóvel nesse período?";
        tasks.push(item);
        continue;
      }
      const updates={
        NOVO_CHAMADO:ticket.responsibility?"A equipe analisou a solicitação.":"A solicitação foi encaminhada ao gestor patrimonial para análise.",
        EM_COTACAO:"A equipe está avaliando os orçamentos.",
        AGUARDANDO_APROVACAO:"Estamos aguardando a aprovação do orçamento.",
        APROVADO_AGENDAMENTO:ticket.scheduledStartAt ? "A visita está prevista para "+visitPeriod(ticket.scheduledStartAt,ticket.scheduledEndAt)+"." : "Estamos combinando a visita com o prestador.",
        EM_EXECUCAO:"O serviço está em andamento.",
        CONCLUIDO_VALIDACAO:"A conclusão do serviço foi informada.",
        FINALIZADO:"A ordem foi finalizada.",
        CANCELADO:"A ordem foi cancelada.",
      };
      item.preset="Olá, "+person.name+"! Atualização da ordem "+ticket.protocol+" ("+categories[ticket.category]+"). "+(n.repairPhase ? phases[n.repairPhase]+"." : updates[ticket.status]);
    }
    tasks.push(item);
  }
  const match=warrantyId ? (await warrantyMatches([id])).get(id)?.find(w=>w.quote===warrantyId) : undefined;
  const warranty=match ? {
    name:(await getAccountNames([match.provider]))(match.provider).name,
    label:"Prestador da "+match.protocol, phone:match.provider.phone??"", protocol:match.protocol,
  } : null;
  const lines = {
    INQUILINO:"Vamos orientar o inquilino sobre o reparo.",
    CONDOMINIO:"Vamos encaminhar a situação ao condomínio.",
    PROPRIETARIO:"Vamos providenciar orçamentos para sua análise.",
  };
  const fields = { documento:ticket.paymentDocument==="RECIBO" ? "recibo" : ticket.paymentDocument==="NOTA_FISCAL" ? "nota fiscal" : "documento do serviço", protocolo:ticket.protocol, categoria:categories[ticket.category], imovel:propertyCodeLabel(ticket.property.code)+" · "+ticket.property.title,
    periodo:visitPeriod(ticket.scheduledStartAt,ticket.scheduledEndAt),
    encaminhamento:ticket.responsibility ? lines[ticket.responsibility] : "Avisaremos sobre os próximos passos." };
  const history = ticket.logs.filter(l=>l.isInternal && (l.action.startsWith("WhatsApp") || l.action==="Falha ao abrir WhatsApp")).map(l=>({
    id:l.id,action:l.action,details:l.details,date:dateTime.format(l.createdAt),actor:l.user?.name ?? "Equipe",
  }));
  const hold=await db.noticeSettings.findUnique({where:{scope:reviewScope(id)}});
  const revisions=Object.fromEntries(Object.entries(models).map(([k,v])=>[k,modelRevision(k as keyof typeof models,v)]));
  return {revisions,hold:!!hold,cancelled:ticket.status==="CANCELADO",tasks,models,fields,history,warranty,recipients:participants ?? (ownerIsRequester ? [owner,provider] : [requester,owner,provider]),version:ticket.updatedAt.toISOString(),now:feed.now};
}
