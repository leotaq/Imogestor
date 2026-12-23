import { reviewsReady } from "./technical-review";
import { internalOrders } from "@/lib/internal-orders";
import { warrantyClaims, warrantyMatches } from "@/lib/warranty";
import { repairsReady } from "./owner-repair";
import { getDatabase } from "./db";
import { getAccountNames, accountIdentity } from "./novabase-catalog";
import { assignmentRoles } from "./roles";
import { reviewScope, taskScope } from "./messages";
import { dateTime, saoPauloDateInput } from "./tickets";
import { allowedNow, defaultOffice, defaultPersonal, noticesFor, officeSchema, personalSchema, priorityOf } from "./notice-rules";
import type { Actor } from "./ticket-policy";

export async function noticeFeed(user: Actor, ticketId?: string, includeDeferred = false) {
  if (!assignmentRoles.includes(user.role)) return null;
  const db = getDatabase();
  const [schema] = await db.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('novo_gestor."NoticeFlag"') IS NOT NULL AND
      to_regclass('novo_gestor."TicketAssignment"') IS NOT NULL AS ready`;
  if (!schema.ready) return null;
  const date = new Date(), now = date.getTime();
  const scope = "user:" + user.id;
  const reviews=await reviewsReady(db) ? await db.technicalReview.findMany({
    where:{ticketId,phase:{in:["open","return","reported"]},ticket:{deletedAt:null,status:{in:["FINALIZADO","CONCLUIDO_VALIDACAO"]}}},
    select:{ticketId:true,phase:true,revision:true,updatedAt:true},
  }) : [];
  const reviewById=new Map(reviews.map(r=>[r.ticketId,r]));
  const [settings, orders] = await Promise.all([
    db.noticeSettings.findMany({ where: { scope: { in: ["office", scope] } } }),
    db.ticket.findMany({
      where: { id: ticketId, deletedAt: null, OR: [
        {id:{in:[...reviewById.keys()]}},
        { status: { notIn: ["FINALIZADO","CANCELADO"] } },
        { status: "FINALIZADO", paymentDocument:{in:["RECIBO","NOTA_FISCAL"]},quotes:{some:{status:"APROVADO"}} },
        { status: "FINALIZADO", finalizedAt: { gte: new Date(now - 30 * 86400000) } },
        { status: "FINALIZADO", paymentPaidAt: { gte: new Date(now - 30 * 86400000) } },
      ] },
      select: {
        id: true, protocol: true, updatedAt:true, finalizedAt:true, paymentPaidAt:true, createdAt: true, status: true, urgency: true, responsibility: true,
        requesterType:true,requesterId:true,property:{select:{ownerId:true}},
        slaDeadline: true, scheduledStartAt: true, scheduledEndAt: true, approvalExpiresAt: true, paymentDocument: true,
        assignment: { select: { managerId: true, manager: { select: accountIdentity }, revision: true, unread: true } },
        logs: {
          where: { action: { in: ["Visita reagendada","Garantia acionada","Visita em garantia agendada","Reparo em garantia validado","Ordem interna aberta","Chamado aberto","Chamado aberto pelo formulário público","Pagamento confirmado","Triagem atualizada","Responsabilidade transferida","Orçamento aprovado pelo link",
            "Orçamento recusado pelo link","Orçamento recebido","Orçamento revisado","Link de aprovação emitido",
            "Status atualizado","Pagamento voltou a pendente","Documento financeiro recebido","Documento financeiro pendente","Documento financeiro enviado"] } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }], distinct: ["action"],
          select: { id: true, action: true, createdAt: true },
        },
        quoteInvites: { select: { providerId: true, invitationId: true, createdAt: true, provider: { select: { name: true } } } },
        quotes: { where: { status: { not: "RECUSADO" } }, select: { providerId: true } },
      },
    }),
  ]);
  const office = officeSchema.catch(defaultOffice).parse(settings.find(s => s.scope === "office")?.config);
  const personal = personalSchema.catch(defaultPersonal).parse(settings.find(s => s.scope === scope)?.config);
  const nameOf = await getAccountNames(orders.flatMap(t => t.assignment ? [t.assignment.manager] : []));
  const repairs=await repairsReady(db) ? await db.ownerRepair.findMany({
    where:{ticketId:{in:orders.map(t=>t.id)},phase:{in:["review","revise","active","reported"]}},
    select:{ticketId:true,phase:true,revision:true,updatedAt:true,deadline:true},
  }) : [];
  const byOrder=new Map(repairs.map(r=>[r.ticketId,r]));
  const warranties=await warrantyMatches(orders.filter(t=>!byOrder.has(t.id) &&
    (t.status==="NOVO_CHAMADO"||t.status==="EM_COTACAO")).map(t=>t.id),db,now);
  const internal=await internalOrders(orders.map(t=>t.id),db);
  const claims=await warrantyClaims(orders.map(t=>t.id),db);
  const holds=await db.noticeSettings.findMany({where:{scope:{in:orders.map(t=>reviewScope(t.id))}}});
  const paused=new Map(holds.map(h=>[h.scope,(h.config as {revision:string}).revision]));
  const items = orders.flatMap(t => {
    const sameOwner=t.property ? t.property.ownerId===t.requesterId : t.requesterType==="PROPRIETARIO";
    const rows=noticesFor({...t,sameOwner,review:reviewById.get(t.id),claim:claims.get(t.id),participants:internal.get(t.id)?.participants,repair:byOrder.get(t.id),warranties:warranties.get(t.id)}, user.id, t.assignment ? nameOf(t.assignment.manager).name : "Sem responsável", now);
    const revision=paused.get(reviewScope(t.id));
    if (!revision) return rows;
    const active=rows.filter(n=>n.kind!=="whatsapp");
    active.push({key:t.id+":restore:"+revision,id:t.id,protocol:t.protocol,managerId:t.assignment?.managerId??null,
      manager:t.assignment?nameOf(t.assignment.manager).name:"Sem responsável",urgency:t.urgency,
      kind:"service",title:"Conferir comunicação da ordem restaurada",time:t.updatedAt.getTime(),due:null,priority:false,read:false,restored:true});
    return active;
  });
  const flags = await db.noticeFlag.findMany({
    where: { scope: { in: [scope, "team"] }, key: { in: items.map(n => n.key) } },
  });
  const byKey = new Map(flags.map(f => [f.scope + "/" + f.key, f]));
  const states = await db.noticeSettings.findMany({ where: { scope: { in: items.filter(n => n.kind === "whatsapp").map(n => taskScope(n.key)) } } });
  const deferred = new Set(states.filter(s => Number((s.config as { until?: number })?.until) > now).map(s => s.scope));
  const reservations = new Map<string, {actor:string; expires:number}>();
  for (const row of states) {
    const config = row.config as {actor?:string; expires?:number} | null;
    if (config?.actor && config.expires && config.expires > now)
      reservations.set(row.scope, {actor:config.actor, expires:config.expires});
  }
  if (reservations.size) {
    const ids = [...new Set([...reservations.values()].map(r=>r.actor))];
    const users = await db.user.findMany({where:{id:{in:ids}},select:{id:true,name:true,sourcePersonId:true}});
    const resolve = await getAccountNames(users);
    const names = new Map(users.map(u=>[u.id,resolve(u).name]));
    for (const item of items) {
      if (item.kind !== "whatsapp") continue;
      const reservation = reservations.get(taskScope(item.key));
      if (!reservation) continue;
      item.busy = reservation.actor !== user.id;
      const who = item.busy ? names.get(reservation.actor) ?? "outro integrante da equipe" : "você";
      item.preparation = "Em preparo por " + who + " até " + dateTime.format(reservation.expires);
    }
  }
  const notices = items.filter(n => !byKey.get("team/" + n.key)?.done && (includeDeferred || !deferred.has(taskScope(n.key)))).map(n => ({
    ...n, priority: !!byKey.get("team/" + n.key)?.priority, read: !!byKey.get(scope + "/" + n.key)?.read,
  })).sort((a,b) => priorityOf(b, now) - priorityOf(a, now) || a.time - b.time || a.key.localeCompare(b.key));
  return { notices, personal, office: user.role === "ADMIN" ? office : null,
    allowed: allowedNow(date, user.id, office, personal), today: saoPauloDateInput(date), now };
}
