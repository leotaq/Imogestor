import { executives } from "@/lib/roles";
import { PropertyMap } from "@/components/property-map";
import { PropertyCode } from "@/components/property-code";
import {getDatabase} from "@/lib/db";import {fmt,protocol} from "@/lib/contracts";

import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { InspectionNav } from "@/components/inspections/navigation";
import { InspectionAction } from "@/components/inspections/action-form";

import { requireUser } from "@/lib/access";
import { inspectionRoles, inspectionManagers, roleLabels } from "@/lib/roles";
import { inspectionDetail, inspectionPeople } from "@/lib/inspection-queries";
import { icons } from "@/components/inspections/icons";
import { Badge } from "@/components/inspections/status";
import { CalendarDays, CalendarClock, ChevronDown, History, MapPin, UserRound, UserRoundCog, Ban, type LucideIcon } from "lucide-react";
import { inspectionTypes } from "@/lib/inspections";
import { dateTime, saoPauloDateInput } from "@/lib/tickets";

function Panel({label,icon:Icon,children,danger=false}:{label:string;icon:LucideIcon;children:React.ReactNode;danger?:boolean}) {
  return <details className="group border-t">
    <summary className={`flex cursor-pointer list-none items-center gap-3 py-4 text-sm font-medium hover:underline [&::-webkit-details-marker]:hidden ${danger?"text-destructive":"text-primary"}`}>
      <Icon aria-hidden className="size-4"/>{label}<ChevronDown aria-hidden className="ml-auto size-4 group-open:rotate-180"/>
    </summary>
    <div className="pb-4">{children}</div>
  </details>;
}

export default async function InspectionDetail({params}:{params:Promise<{id:string}>}) {
  const user=await requireUser(inspectionRoles);
  const id=z.uuid().safeParse((await params).id);
  if(!id.success) notFound();
  const row=await inspectionDetail(user,id.data);
  if(!row) notFound();
  const ct=await getDatabase().contractTask.findUnique({where:{inspectionId:row.id},select:{id:true,number:true,createdAt:true,delivery:true,visitDue:true,stage:true}});
  const manager=inspectionManagers.includes(user.role), own=user.role==="VISTORIADOR"&&row.inspectorId===user.id;
  const inspectors=manager&&["SOLICITADA","AGENDADA","REAGENDAR"].includes(row.status)?await inspectionPeople():[];
  const day=row.scheduledStart?saoPauloDateInput(row.scheduledStart):"";
  const time=(d:Date|null)=>d?d.toLocaleTimeString("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}):"";
  const common={id:row.id,revision:row.revision,today:saoPauloDateInput(new Date())};
  const Icon=icons[row.type];
  const editable=["SOLICITADA","AGENDADA","REAGENDAR"].includes(row.status);
  const scheduled=row.status==="AGENDADA";
  const card="min-w-0 rounded-xl border bg-card p-5 shadow-sm";
  const title="flex items-center gap-2 text-base font-semibold";
  const date=(value:Date)=>value.toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
  const fields=[
    ["Gestão solicitante",row.requesterName],["Vistoriador",row.inspectorName??"A atribuir"],
    ["Prazo desejado",row.desiredBy?date(row.desiredBy):"Sem prazo"],["Prioridade",row.priority?"Alta":"Normal"],
    ["Retirada das chaves",row.keyPickup||"A combinar"],["Contato para acesso",row.accessContact||"A combinar"],
    ["Acesso",row.accessNotes||"A combinar"],["Orientações",row.instructions||"Sem orientações"],
  ];
  return <OperationShell user={user} section="vistorias">
    <InspectionNav user={user} active="lista"/>
    {ct&&<div className="mb-4 rounded-lg bg-secondary p-4 text-sm">{[...executives,"GESTOR"].includes(user.role)?<Link className="text-primary underline" href={"/contratos/"+ct.id}>{protocol(ct)}</Link>:protocol(ct)} · {ct.stage==="canceled"?"Cancelado":"Entrega "+fmt(ct.delivery)+" · Vistoria até "+fmt(ct.visitDue)}</div>}
    <header className="mb-5 flex flex-wrap items-center gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><Icon aria-hidden/></span>
        <div><p className="text-xs font-medium text-muted-foreground">{row.protocol}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{inspectionTypes[row.type]}</h1>
        </div>
      </div>
      <Badge status={row.status}/>
      {row.priority && <span className="text-sm font-semibold text-destructive">Prioridade alta</span>}
    </header>
    <div className="grid min-w-0 items-start gap-5 [overflow-wrap:anywhere] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-secondary/70 p-5">
          <h2 className={title}><MapPin aria-hidden className="size-5 shrink-0 text-primary"/>
            {row.property ? <span><PropertyCode code={row.property.code}/> {row.property.address}</span> : "Imóvel indisponível no cadastro"}
          </h2>
          {manager && <Link href={"/imoveis/"+row.propertyId+"#vistorias"} className="text-sm font-medium text-primary underline underline-offset-4">Ficha do imóvel</Link>}
        </div>
        <dl className="grid gap-x-6 gap-y-5 p-5 text-sm sm:grid-cols-2">
          {fields.map(([label,value])=><div key={label}>
            <dt className="mb-1 text-xs text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-wrap font-medium">{value}</dd>
          </div>)}
          {manager && row.related && <div><dt className="text-muted-foreground">Vistoria anterior</dt><dd><Link className="text-primary underline" href={"/vistorias/"+row.related.id}>{row.related.protocol}</Link></dd></div>}
          {row.reference && <div><dt className="text-muted-foreground">Referência externa</dt><dd>{row.reference}</dd></div>}
        </dl>
      </section>
      <aside key={row.revision} className={card+" xl:col-start-2 xl:row-span-2 xl:row-start-1"}>
        <h2 className={title}><CalendarDays aria-hidden className="size-5 text-primary"/>Agendamento</h2>
        <div className="my-4 rounded-lg bg-secondary/70 p-4">
          {row.scheduledStart && row.scheduledEnd ? <>
            <p className="text-sm font-medium">{date(row.scheduledStart)}</p>
            <p className="text-xl font-semibold tabular-nums text-primary">{time(row.scheduledStart)} – {time(row.scheduledEnd)}</p>
            <p className="text-xs text-muted-foreground">Horário de Brasília{row.status==="CANCELADA"?" · Horário liberado":""}</p>
          </> : <p className="font-medium">{row.status==="REAGENDAR"?"Aguardando nova data":"Sem horário"}</p>}
          <p className="mt-3 flex items-center gap-2 text-sm"><UserRound aria-hidden className="size-4 shrink-0"/>{row.inspectorName??"Sem vistoriador"}</p>
        </div>
        {own && scheduled && <div className="mb-4"><InspectionAction {...common} intent="performed"/></div>}
        {manager && row.status==="REALIZADA" && <InspectionAction {...common} intent="close"/>}
        {editable && <>
          {manager && !row.inspectorId && <div className="mb-4"><InspectionAction {...common} intent="assign" inspectors={inspectors}/></div>}
          {!!row.inspectorId && (manager||own) && (scheduled ?
            <Panel label="Reagendar visita" icon={CalendarDays}>
              <InspectionAction {...common} intent="schedule" scheduled day={day} from={time(row.scheduledStart)} to={time(row.scheduledEnd)}/>
            </Panel> : <div className="mb-4"><InspectionAction {...common} intent="schedule"/></div>)}
          {scheduled && <Panel label="Solicitar reagendamento" icon={CalendarClock}>
            <p className="mb-3 text-sm text-muted-foreground">Libera o horário atual até a definição de uma nova data.</p>
            <InspectionAction {...common} intent="reschedule"/>
          </Panel>}
          {manager && row.inspectorId && <Panel label="Trocar vistoriador" icon={UserRoundCog}>
            {scheduled && <p className="mb-3 text-sm text-muted-foreground">A troca libera o horário atual.</p>}
            <InspectionAction {...common} intent="assign" assigned inspectors={inspectors.filter(p=>p.id!==row.inspectorId)}/>
          </Panel>}
          {manager && <Panel label="Cancelar vistoria" icon={Ban} danger><InspectionAction {...common} intent="cancel"/></Panel>}
        </>}
        <p className="mt-2 border-t pt-4 text-xs leading-5 text-muted-foreground">A vistoria, as fotos e o laudo ficam no SAMI.</p>
      </aside>
      <section className={card}>
        <h2 className={title}><History aria-hidden className="size-5 text-primary"/>Histórico da vistoria</h2>
        <ol className="ml-2 mt-5">{row.events.map(e=><li key={e.id} className="relative border-l pb-5 pl-5 text-sm last:border-transparent last:pb-0">
          <span aria-hidden className="absolute top-1 -left-1.5 size-3 rounded-full border-2 border-card bg-primary ring-1 ring-border"/>
          <div className="flex flex-wrap items-center justify-between gap-x-2"><strong className="font-semibold">{e.action}</strong>
            <time dateTime={e.createdAt.toISOString()} className="text-xs tabular-nums text-muted-foreground">{dateTime.format(e.createdAt)}</time>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{e.actorName} · {roleLabels[e.actorRole]}</p>
          {e.note && <p className="mt-2 whitespace-pre-wrap rounded-md bg-secondary/60 px-3 py-2">{e.note}</p>}
        </li>)}</ol>
      </section>
    </div>
    {row.property && <PropertyMap key={row.property.id} property={row.property}/>}
  </OperationShell>;
}
