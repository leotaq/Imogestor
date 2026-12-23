import { visitEnd } from "./visits";
import { keyHolder } from "./participants";
import { phases } from "./repair-rules";
import type { Template } from "./messages";
import { z } from "zod";
import { saoPauloDateInput, statusLabel } from "./tickets";
import type { TicketStatus, Urgency } from "@/generated/prisma/enums";

export const kinds = {
  claim: "Ordens sem responsável", transfer: "Transferências", emergency: "Emergências",
  budget: "Orçamentos", approval: "Aprovações e recusas", deadline: "Prazos vencidos",
  service: "Conclusão e pagamento", fiscal: "Documentos fiscais", whatsapp: "WhatsApp pendente",
  digest: "Resumo diário",
};
export type Kind = keyof typeof kinds;
export type Notice = {
  key: string; id: string; protocol: string; manager: string; managerId: string | null;
  urgency: Urgency; kind: Exclude<Kind,"digest">; title: string; time: number;
  restored?: boolean; preparation?: string; busy?: boolean;
  due: number | null; priority: boolean; read: boolean; transfer?: string; template?: Template; participantId?:string; repairPhase?:string; claimProtocol?:string; reviewReturn?:boolean;
};
export const channels = ["visual", "sound", "desktop"] as const;
export const hours = z.object({ start: z.iso.time({ precision: -1 }), end: z.iso.time({ precision: -1 }) });
export const officeSchema = hours.extend({
  days: z.array(z.number().int().min(0).max(6)).min(1), duty: z.array(z.string()),
});
export const personalSchema = hours.extend({
  custom: z.boolean(), events: z.record(z.enum(Object.keys(kinds) as Kind[]), z.array(z.enum(channels))),
});
export const defaultOffice = officeSchema.parse({ start: "08:00", end: "18:00", days: [1,2,3,4,5], duty: [] });
export const defaultPersonal = personalSchema.parse({
  start: "08:00", end: "18:00", custom: false,
  events: Object.fromEntries(Object.keys(kinds).map(k => [k, ["visual"]])),
});
export function allowedNow(date: Date, id: string, office: typeof defaultOffice, personal: typeof defaultPersonal) {
  const day = new Date(saoPauloDateInput(date)).getUTCDay();
  const time = date.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const within = (h: typeof defaultPersonal | typeof defaultOffice) => time >= h.start && time < h.end;
  const business = office.days.includes(day) && within(office);
  const normal = business && (!personal.custom || within(personal));
  return { normal, emergency: business ? normal : office.duty.includes(id) };
}

export function priorityOf(item: Notice, now: number) {
  if (item.urgency === "EMERGENCIAL") return 3;
  if (item.priority || (item.due !== null && item.due <= now)) return 2;
  return item.urgency === "ALTA" || now - item.time >= 86400000 ? 1 : 0;
}

type Source = {
  sameOwner?:boolean; finalizedAt?:Date|null; paymentPaidAt?:Date|null;
  review?:{phase:string;revision:string;updatedAt:Date};
  claim?:{protocol:string};
  participants?: {id:string;name:string;label:string}[];
  warranties?: {key:string;ends:Date;protocol:string;reviewed:boolean}[];
  repair?: {phase:string; revision:string; updatedAt:Date; deadline:Date|null};
  id: string; protocol: string; status: TicketStatus; urgency: Urgency; createdAt: Date;
  slaDeadline: Date; scheduledStartAt?: Date | null; scheduledEndAt: Date | null; approvalExpiresAt: Date | null;
  responsibility: string | null; paymentDocument: string | null;
  assignment: { managerId: string; unread: boolean; revision: string } | null;
  logs: { id: string; action: string; createdAt: Date }[];
  quoteInvites: { invitationId: string; providerId: string; createdAt: Date; provider: { name: string } }[];
  quotes: { providerId: string }[];
};

export function noticesFor(t: Source, viewer: string, manager: string, now: number) {
  const result: Notice[] = [];
  const a = t.assignment;
  const log = (...types: string[]) => t.logs.find(l => types.includes(l.action));
  const stage = log("Visita reagendada","Garantia acionada","Visita em garantia agendada","Reparo em garantia validado","Status atualizado", "Pagamento voltou a pendente", "Orçamento aprovado pelo link");
  function add(kind: Notice["kind"], title: string, event?: { id: string; createdAt: Date }, due: Date | null = null, transfer?: string) {
    result.push({ kind, title, id: t.id, protocol: t.protocol, urgency: t.urgency, manager, managerId: a?.managerId ?? null,
      key: [t.id,kind,event?.id ?? "base"].join(":"), time: (event?.createdAt ?? t.createdAt).getTime(),
      due: due?.getTime() ?? null, priority: false, read: false, transfer });
  }
  function message(template: Template, title: string, event?: { id: string; createdAt: Date }, suffix = "") {
    add("whatsapp", title, event);
    const item = result[result.length - 1];
    item.template = template;
    item.key += suffix;
  }
  if (t.status === "CANCELADO") return result;
  if(t.review){
    const event={id:t.review.revision,createdAt:t.review.updatedAt};
    add("service",t.review.phase==="open"?"Analisar contestação do reparo":t.review.phase==="return"?"Acompanhar retorno técnico":"Validar retorno do prestador",event);
    if(t.review.phase==="return"){
      message("custom","Solicitar retorno técnico ao prestador",event,":review");
      result[result.length-1].reviewReturn=true;
    }
  }
  const finish=visitEnd(t.scheduledStartAt,t.scheduledEndAt);
  const expiredVisit=t.status==="APROVADO_AGENDAMENTO" && !!finish && finish.getTime()<=now;
  if (!t.claim && !t.repair && (t.status==="CONCLUIDO_VALIDACAO" || t.status==="FINALIZADO") &&
      (t.paymentDocument==="RECIBO" || t.paymentDocument==="NOTA_FISCAL")) {
    const doc=log("Documento financeiro recebido","Documento financeiro pendente","Documento financeiro enviado");
    if(doc?.action!=="Documento financeiro recebido"){
      const sent=doc?.action==="Documento financeiro enviado";
      add("fiscal",sent?"Documento para conferência":"Documento fiscal pendente",doc??stage);
      if(!sent) message("document",t.paymentDocument==="RECIBO"?"Solicitar recibo ao prestador":"Solicitar nota fiscal ao prestador",doc,":document");
    }
  }
  if(t.status==="FINALIZADO" && Math.max(t.finalizedAt?.getTime()??0,t.paymentPaidAt?.getTime()??0)<now-30*86400000 &&
    (t.finalizedAt || t.paymentPaidAt)) return result;
  const internal = t.participants !== undefined;
  const triage = log("Triagem atualizada");
  const event = t.repair ? {id:t.repair.revision,createdAt:t.repair.updatedAt} : t.status==="NOVO_CHAMADO" ? triage ?? log("Ordem interna aberta") : stage;
  for (const p of t.review || expiredVisit ? [] : t.participants ?? []) {
    if (p.label === keyHolder) {
      const start = t.scheduledStartAt, end = t.scheduledEndAt;
      if (t.status !== "APROVADO_AGENDAMENTO" || t.repair || !start || !end || end < start || !finish || finish<=start || finish.getTime()<=now) continue;
      message("access", "Combinar acesso com " + p.name + " · Chaves", stage,
        ":chaves:" + start.getTime() + ":" + end.getTime() + ":" + p.id);
      result[result.length-1].participantId = p.id;
      continue;
    }
    message("custom", "Avisar "+p.name+" · "+p.label+" · "+(t.repair ? phases[t.repair.phase] : statusLabel({status:t.status,covered:!!t.claim,ownerCompleted:false,paid:false})),event,":"+t.status+":"+p.id);
    result[result.length-1].participantId=p.id;
    if (t.repair) result[result.length-1].repairPhase=t.repair.phase;
  }
  if (t.status === "FINALIZADO") {
    const payment = log("Pagamento confirmado");
    if (!t.claim && payment) message("payment","Confirmar pagamento ao prestador",payment);
    return result;
  }
  const opened = log("Chamado aberto","Chamado aberto pelo formulário público");
  if (!internal && opened && t.status === "NOVO_CHAMADO" && !t.responsibility) message("opening","Confirmar abertura ao solicitante",opened);
  if (!a) add("claim", "Ordem sem responsável", undefined, t.slaDeadline);
  if (a?.managerId === viewer && a.unread) {
    add("transfer", internal && t.status==="NOVO_CHAMADO" && !log("Responsabilidade transferida") ? "Ordem interna para sua triagem" : "Ordem transferida para você", { id: a.revision, createdAt: log("Responsabilidade transferida")?.createdAt ?? t.createdAt }, null, a.revision);
  }
  if (t.status !== "CONCLUIDO_VALIDACAO") {
    if (t.urgency === "EMERGENCIAL") add("emergency", "Emergência em aberto", undefined, t.slaDeadline);
    const due = finish ?? t.slaDeadline;
    if (!t.repair?.deadline && due.getTime() <= now) add("deadline", t.scheduledEndAt ? "Prazo do serviço vencido" : "Prazo de atendimento vencido", { id: due.toISOString(), createdAt: due }, due);
  }
  if (t.repair) {
    const {phase,deadline,revision,updatedAt}=t.repair;
    const event={id:revision,createdAt:updatedAt};
    if (phase==="reported") add("service","Validar conclusão do reparo pelo proprietário",event);
    else {
      if (phase==="review") add("approval","Analisar proposta de reparo do proprietário",event);
      if (phase==="revise") add("service","Aguardar novo prazo do proprietário",event);
      if (deadline && deadline.getTime()<=now) {
        const late={id:"reparo-"+deadline.getTime(),createdAt:deadline};
        add("deadline","Reparo do proprietário em atraso",late,deadline);
        message("reminder","Solicitar posição ao proprietário",late);
      }
    }
    return result;
  }
  for (const w of t.warranties ?? []) {
    if (w.reviewed || !["NOVO_CHAMADO","EM_COTACAO"].includes(t.status) || w.ends.getTime()<=now) continue;
    add("budget","Conferir garantia da "+w.protocol+" antes de cotar",undefined,w.ends);
    result[result.length-1].key=w.key;
  }
  if (!t.claim && !internal && t.responsibility && triage) message("triage", "Informar o proprietário sobre a triagem", triage);
  if (t.status === "EM_COTACAO") {
    const latest = log("Orçamento recebido","Orçamento revisado","Orçamento recusado pelo link");
    if (latest) add(latest.action.includes("recusado") ? "approval" : "budget", latest.action, latest);
    for (const invite of t.quoteInvites) {
      if (!t.quotes.some(q => q.providerId === invite.providerId)) {
        message("invite", "Enviar convite a " + invite.provider.name, { id: invite.invitationId, createdAt: invite.createdAt });
      }
    }
  }
  if (t.status === "AGUARDANDO_APROVACAO") {
    const link = log("Link de aprovação emitido");
    const expired = !t.approvalExpiresAt || t.approvalExpiresAt.getTime() <= now;
    add("approval", expired ? "Renovar link de aprovação" : "Aguardando decisão do aprovador", link, t.approvalExpiresAt);
    if (!expired) message("approval", "Enviar link ao aprovador", link);
  }
  if (t.status === "APROVADO_AGENDAMENTO") {
    if (expiredVisit) return result;
    if (t.claim) {
      if (!t.scheduledEndAt) add("service","Agendar reparo em garantia",stage);
      message("custom", t.scheduledEndAt ? "Confirmar visita em garantia" : "Encaminhar reparo em garantia ao prestador",stage,":garantia");
      result[result.length-1].claimProtocol=t.claim.protocol;
      if (!internal && t.scheduledEndAt) message("access","Avisar o solicitante da visita",stage,":access");
      return result;
    }
    add("approval", "Orçamento aprovado · conferir agendamento", stage);
    message("visit", "Confirmar a visita com o prestador", stage);
    if (!internal) message("access", "Avisar o solicitante da visita", stage, ":access");
  }
  if (t.status === "CONCLUIDO_VALIDACAO") {
    add("service", t.claim ? "Validar reparo em garantia" : "Serviço concluído · pagamento pendente", stage);
    if (!t.review && !internal) message("completion","Confirmar solução com o solicitante",stage,":completion");
    if (!t.review && !internal && !t.sameOwner) message("ownerCompletion","Informar conclusão ao proprietário",stage,":owner");

  }
  return result;
}
