import { History } from "lucide-react";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { getDatabase } from "@/lib/db";
import { accountIdentity, getAccountNames } from "@/lib/novabase-catalog";
import { roleLabels } from "@/lib/roles";
import { eventLabels } from "@/lib/property-events";
import { saoPauloDateInput, categories } from "@/lib/tickets";
import { PropertyEventForm } from "./property-event-form";

export async function PropertyHistory({propertyId,filter}:{propertyId:string;filter?:string}){
  const db=getDatabase();
  const [schema]=await db.$queryRaw<{ready:boolean}[]>`SELECT to_regclass('novo_gestor."PropertyEvent"') IS NOT NULL AS ready`;
  if(!schema.ready) return null;
  const [events,orders]=await Promise.all([
    db.propertyEvent.findMany({where:{propertyId},orderBy:[{occurredOn:"desc"},{createdAt:"desc"}]}),
    db.ticket.findMany({where:{sourcePropertyId:propertyId,deletedAt:null},orderBy:{createdAt:"desc"},
      select:{id:true,protocol:true,category:true,status:true,createdAt:true,finalizedAt:true}}),
  ]);
  const accounts=await db.user.findMany({where:{id:{in:[...new Set(events.map(e=>e.authorId))]}},select:{id:true,...accountIdentity}});
  const name=await getAccountNames(accounts);
  const authors=new Map(accounts.map(a=>[a.id,name(a).name]));
  const byId=new Map(events.map(e=>[e.id,e]));
  const tickets=new Map(orders.map(o=>[o.id,o]));
  const resolved=new Set(events.map(e=>e.resolvesId));
  const open=events.filter(e=>e.kind==="divergencia" && !resolved.has(e.id));
  const today=saoPauloDateInput(new Date());
  const timeline=[
    ...events.map(e=>({event:e,order:e.ticketId?tickets.get(e.ticketId):undefined,day:e.occurredOn,time:e.createdAt.getTime()})),
    ...orders.map(o=>({event:null,order:o,day:saoPauloDateInput(o.finalizedAt??o.createdAt),time:(o.finalizedAt??o.createdAt).getTime()})),
  ].sort((a,b)=>b.day.localeCompare(a.day)||b.time-a.time);
  const rows=filter==="pendentes"?timeline.filter(r=>r.event && open.includes(r.event)):filter==="registros"?timeline.filter(r=>r.event):timeline;
  return <section id="historico" className="mb-5 scroll-mt-20 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
    <h2 className="flex items-center gap-2 font-semibold"><History aria-hidden className="size-5 text-primary"/>Histórico do imóvel</h2>
    <p className="mt-1 text-sm text-muted-foreground">Vistorias, ocorrências e reparos entre locações · Acesso da gestão</p>
    <datalist id="ordens-imovel">{orders.map(o=><option key={o.id} value={o.protocol}>{categories[o.category]}</option>)}</datalist>
    <PropertyEventForm propertyId={propertyId} today={today} initialId={randomUUID()}/>
    <nav aria-label="Filtrar histórico" className="my-4 flex flex-wrap gap-2 text-sm">
      {[["todos","Tudo"],["registros","Registros"],["pendentes","Divergências abertas ("+open.length+")"]].map(([key,label])=>
        <Link key={key} href={"?historico="+key+"#historico"} aria-current={(filter??"todos")===key?"page":undefined}
          className="rounded-md border px-3 py-2 text-primary aria-[current=page]:bg-secondary aria-[current=page]:font-semibold">{label}</Link>)}
    </nav>
    {!rows.length && <p className="text-sm text-muted-foreground">{filter==="pendentes"?"Nenhuma divergência em aberto.":"Nenhum registro encontrado."}</p>}
    <ol className="max-h-[34rem] overflow-y-auto pl-6 [&>li]:before:absolute [&>li]:before:-left-4 [&>li]:before:inset-y-0 [&>li]:before:border-l text-sm">
      {rows.map(({event:e,order:o,day})=>{
        const issue=e?.resolvesId ? byId.get(e.resolvesId) : null;
        const pending=e?.kind==="divergencia" && !resolved.has(e.id);
        return <li key={e?.id??o?.id} className="relative border-b py-3 pr-2 last:border-0">
          <span aria-hidden className="absolute -left-[21px] top-4 size-2.5 rounded-full border-2 border-card bg-primary ring-1 ring-border"/>
          <div className="flex flex-wrap items-center gap-2">
            <time dateTime={day} className="text-xs text-muted-foreground">{day.split("-").reverse().join("/")}</time>
            <strong>{e?eventLabels[e.kind as keyof typeof eventLabels]:o?.finalizedAt?"Ordem finalizada":"Abertura de ordem"}</strong>
            {e?.kind==="divergencia" && <span className={pending?"rounded bg-amber-100 px-2 text-amber-900":"rounded bg-secondary px-2 text-primary"}>{pending?"Pendente":"Resolvida"}</span>}
          </div>
          {issue && <p className="mt-1 break-words text-muted-foreground">Divergência · {issue.description}</p>}
          {e && <p className="my-1 whitespace-pre-wrap break-words">{e.room && <b>{e.room} · </b>}{e.description}</p>}
          {e?.inspectionId && <Link className="font-medium text-primary underline" href={"/vistorias/"+e.inspectionId}>Consultar vistoria</Link>}
          {o && <Link className="font-medium text-primary underline" href={"/ordens/"+o.id}>{o.protocol} · {categories[o.category]}</Link>}
          {e && <p className="mt-1 text-xs text-muted-foreground">Registrado por {authors.get(e.authorId)??"Equipe"}{e.authorRole && " · "+roleLabels[e.authorRole]}</p>}
          {pending && <PropertyEventForm propertyId={propertyId} today={today} initialId={randomUUID()} parent={e.id} min={e.occurredOn}/>}
        </li>;
      })}
    </ol>
  </section>;
}
