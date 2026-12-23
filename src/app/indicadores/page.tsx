import {HrOverview} from "@/components/hr-overview";
import { Bell, MessageCircle, Clock3, Repeat } from "lucide-react";
import Link from "next/link";
import { OperationShell } from "@/components/operation-shell";
import { Button } from "@/components/ui/button";
import { requireOverview } from "@/lib/access";
import { assignmentRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { assignmentsReady, activeManagers } from "@/lib/assignments";
import { noticeFeed } from "@/lib/notices";
import { accountIdentity, getAccountNames } from "@/lib/novabase-catalog";
import { actions, average, duration, metrics, periodStart } from "@/lib/performance";
import { dateTime } from "@/lib/tickets";

export const metadata={title:"Indicadores de desempenho"};
export default async function Indicators({searchParams}:{searchParams:Promise<{dias?:string;gestor?:string}>}){
  const user=await requireOverview(assignmentRoles);
  if(user.role==="RH")return <HrOverview user={user} section="indicadores"/>;
  const params=await searchParams;
  const days=[7,30,90].includes(Number(params.dias))?Number(params.dias):30;
  const db=getDatabase();
  const feed=await assignmentsReady(user)?await noticeFeed(user):null;
  if(!feed) return <OperationShell user={user} section="indicadores">Ative a Central de Notificações para consultar os indicadores.</OperationShell>;
  const start=periodStart(feed.now,days);
  const deadlines=new Map(feed.notices.filter(n=>n.kind==="deadline").map(n=>[n.id,n.due!]));
  const [managers,assigned,orders]=await Promise.all([
    activeManagers(db),
    db.ticketAssignment.findMany({where:{ticket:{deletedAt:null}},distinct:["managerId"],select:{managerId:true,manager:{select:accountIdentity}}}),
    db.ticket.findMany({
      where:{deletedAt:null,OR:[{id:{in:[...deadlines.keys()]}},{status:"AGUARDANDO_APROVACAO"},
        {logs:{some:{createdAt:{gte:new Date(start)},action:{in:[actions.sent,actions.dismissed,actions.accepted,actions.refused,actions.claim,actions.repeat]}}}}]},
      select:{id:true,protocol:true,status:true,assignment:{select:{managerId:true}},
        logs:{where:{action:{in:Object.values(actions)}},orderBy:[{createdAt:"asc"},{id:"asc"}],select:{action:true,createdAt:true,details:true}}},
      orderBy:{createdAt:"desc"},
    }),
  ]);
  const nameOf=await getAccountNames(assigned.map(a=>a.manager));
  const names=new Map(managers.map(m=>[m.id,m.name]));
  for(const a of assigned) names.set(a.managerId,nameOf(a.manager).name);
  names.set("sem","Sem responsável");
  const manager=params.gestor && names.has(params.gestor)?params.gestor:"";
  const rows=orders.map(t=>{
    const owner=t.assignment?.managerId??"sem";
    return {id:t.id,protocol:t.protocol,owner,late:deadlines.get(t.id),approval:t.status==="AGUARDANDO_APROVACAO",
      ...metrics({...t,manager:owner},start,feed.now)};
  }).filter(r=>!manager||manager===r.owner);
  const sum=(key:"sent"|"dismissed")=>rows.reduce((acc,r)=>acc+r[key],0);
  const responses=rows.flatMap(r=>r.response===null?[]:[r.response]);
  const decisions=rows.flatMap(r=>r.decisions);
  const waiting=rows.filter(r=>r.approval).sort((a,b)=>(b.waiting??-1)-(a.waiting??-1));
  const overdue=rows.filter(r=>r.late!==undefined).sort((a,b)=>a.late!-b.late!);
  const repeats=rows.filter(r=>r.repeat);
  const groups=Array.from(names).filter(([id])=>!manager||manager===id).map(([id,name])=>({
    id,name,count:overdue.filter(r=>r.owner===id).length,
  })).sort((a,b)=>b.count-a.count);
  const link=(r:typeof rows[number])=><Link className="font-semibold text-primary underline" href={"/ordens/"+r.id}>{r.protocol}</Link>;
  const card="min-w-0 rounded-xl border bg-card p-4 shadow-xs";
  const select="h-10 rounded-lg border bg-card px-3 text-sm";
  return <OperationShell user={user} section="indicadores">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Indicadores de desempenho</h1>
        <p className="mt-1 text-sm text-muted-foreground">Gestão patrimonial · {dateTime.format(feed.now)} · Brasília</p></div>
      <form action="/indicadores" className="flex flex-wrap items-end gap-2 text-sm">
        <label className="grid gap-1">Período<select className={select} name="dias" defaultValue={days}>
          {[7,30,90].map(d=><option key={d} value={d}>Últimos {d} dias</option>)}</select></label>
        <label className="grid min-w-0 gap-1">Responsável atual<select className={select+" min-w-0 max-w-56"} name="gestor" defaultValue={manager}>
          <option value="">Toda a carteira</option>{Array.from(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        <Button>Aplicar</Button>
      </form>
    </header>
    <h2 className="mb-3 text-lg font-semibold">Resultados no período</h2>
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ["Primeiro aviso",duration(average(responses)),responses.length+(responses.length===1?" ordem":" ordens")+" · média após triagem"],
        ["WhatsApp confirmado",sum("sent"),sum("dismissed")+(sum("dismissed")===1?" dispensa à parte":" dispensas à parte")],
        ["Tempo para decisão",duration(average(decisions)),decisions.length+(decisions.length===1?" decisão":" decisões")+" · aprovação ou recusa"],
        ["Reincidências",repeats.length,repeats.filter(r=>r.claim).length+" com garantia acionada"],
      ].map(([label,value,detail],index)=>{const Icon=[Bell,MessageCircle,Clock3,Repeat][index];return <div className={card} key={label}>
        <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Icon aria-hidden className="size-4 text-primary"/>{label}</dt><dd className="my-2 text-2xl font-semibold text-primary">{value}</dd>
        <dd className="text-xs text-muted-foreground">{detail}</dd>
      </div>})}
    </dl>
    <h2 className="mb-3 mt-6 text-lg font-semibold">Pendências atuais</h2>
    <p className="mb-3 text-sm text-muted-foreground">Inclui ordens anteriores ao período selecionado.</p>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card}><h3 className="font-semibold">Ordens vencidas · {overdue.length}</h3>
        <ul className="mt-4 grid gap-3">{groups.map(g=><li key={g.id} className="text-sm">
          <div className="flex justify-between gap-2"><span className="break-all">{g.name}</span><strong>{g.count}</strong></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-amber-600" style={{width:(100*g.count/Math.max(1,overdue.length))+"%"}}/></div>
        </li>)}</ul>
        {!!overdue.length && <details className="mt-4 text-sm"><summary className="cursor-pointer font-medium text-primary">Ver ordens vencidas</summary>
          {overdue.map(r=><p key={r.id} className="mt-2">{link(r)} · {names.get(r.owner)} · {duration(feed.now-r.late!)} de atraso</p>)}</details>}
      </section>
      <section className={card}><h3 className="font-semibold">Aguardando aprovação · {waiting.length}</h3>
        {!waiting.length && <p className="mt-3 text-sm">Nenhuma aprovação pendente.</p>}
        <ul className="divide-y">{waiting.map(r=><li className="flex flex-wrap justify-between gap-2 py-3 text-sm" key={r.id}>
          <span>{link(r)} · {names.get(r.owner)}</span><strong>{r.waiting===null?"Sem data de emissão":duration(r.waiting)}</strong>
        </li>)}</ul>
      </section>
    </div>
    <section className={card+" mt-4"}><h2 className="font-semibold">Ordens com reincidência</h2>
      {!repeats.length && <p className="mt-2 text-sm">Nenhuma reincidência registrada no período.</p>}
      {repeats.map(r=><p key={r.id} className="mt-2 text-sm">{link(r)} · {names.get(r.owner)} · {r.claim?"Garantia acionada":"Ordem anterior "+r.previous}</p>)}
    </section>
    <details className={card+" mt-4 text-sm"}><summary className="cursor-pointer font-semibold">Como os indicadores são calculados</summary>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>O filtro usa o responsável atual da ordem, inclusive após transferências. O período inclui hoje. Ordens excluídas ficam fora.</li>
        <li>Primeiro aviso mede da primeira triagem ao primeiro envio confirmado depois dela. Apenas primeiros envios no período entram na média.</li>
        <li>WhatsApp soma confirmações manuais no período. Dispensar, adiar ou abrir o aplicativo não confirma envio. O sistema não mede leitura.</li>
        <li>A espera começa na primeira emissão do link de cada rodada. Renovar o link mantém o início. A média considera decisões registradas no período.</li>
        <li>Vencimentos seguem os alertas de prazo da Central. Reincidências contam cada ordem uma vez por vínculo confirmado ou garantia acionada no período.</li>
      </ul>
    </details>
  </OperationShell>;
}
