import Link from "next/link";
import { OperationShell } from "@/components/operation-shell";
import { InspectionNav } from "@/components/inspections/navigation";
import { requireUser } from "@/lib/access";
import { inspectionRoles } from "@/lib/roles";
import { inspectionPeople, inspectionRows } from "@/lib/inspection-queries";
import { addDays, calendarBounds, weekOf } from "@/lib/inspection-calendar";
import { inspectionStatuses } from "@/lib/inspections";
import { saoPauloDateInput } from "@/lib/tickets";
import { buttonVariants } from "@/components/ui/button";

import { InspectionList } from "@/components/inspections/list";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
type Status = keyof typeof inspectionStatuses;

export default async function Agenda({searchParams}:{searchParams:Promise<{semana?:string;responsavel?:string;situacao?:string}>}) {
  const user=await requireUser(inspectionRoles);
  const params=await searchParams;
  const people=user.role==="VISTORIADOR"?[]:await inspectionPeople();
  const inspectorId=people.find(p=>p.id===params.responsavel)?.id;
  const statuses=Object.keys(inspectionStatuses) as Status[];
  const status=statuses.find(key=>key===params.situacao);
  const pending=params.situacao==="pendentes";
  const filter=status??(pending?"pendentes":"");
  const suffix=(inspectorId?"&responsavel="+encodeURIComponent(inspectorId):"")+(filter?"&situacao="+filter:"");
  const start=weekOf(params.semana),days=Array.from({length:7},(_,i)=>addDays(start,i));
  const selection = status ?? (pending ? {in: ["SOLICITADA","REAGENDAR","AGENDADA"] as Status[]} : undefined);
  const onlyQueue=status==="SOLICITADA" || status==="REAGENDAR";
  const [{rows,total},queue]=await Promise.all([
    inspectionRows(user,{inspectorId,scheduledStart:calendarBounds(start),status:selection},0,500,true),
    inspectionRows(user,{inspectorId,scheduledStart:null,status:selection},0,500),
  ]);
  const weekday=new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"2-digit",month:"2-digit",timeZone:"America/Sao_Paulo"});
  const today=saoPauloDateInput(new Date());
  const week=days.map(day=>({
    day, date:new Date(day+"T15:00:00Z"),
    visits:rows.filter(r=>r.scheduledStart && saoPauloDateInput(r.scheduledStart)===day),
  }));
  const range=new Intl.DateTimeFormat("pt-BR",{day:"numeric",month:"short",year:"numeric",timeZone:"America/Sao_Paulo"});
  const navButton=buttonVariants({variant:"outline",size:"sm"});
  return <OperationShell user={user} section="vistorias">
    <h1 className="mb-5 text-3xl font-semibold tracking-tight">Agenda de vistorias</h1>
    <InspectionNav user={user} active="agenda"/>
    <form key={start+suffix} className="mb-5 grid grid-cols-2 items-end gap-3 text-sm sm:flex sm:flex-wrap">
      <input type="hidden" name="semana" value={start}/>
      {!!people.length && <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Vistoriador <select name="responsavel" className="h-10 rounded-md border bg-card px-3 text-sm text-foreground" defaultValue={inspectorId??""}>
      <option value="">Todos</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Situação <select name="situacao" className="h-10 rounded-md border bg-card px-3 text-sm text-foreground" defaultValue={filter}>
        <option value="">Todas</option>
        <option value="pendentes">Pendentes de visita</option>
        {statuses.map(k=><option key={k} value={k}>{inspectionStatuses[k]}</option>)}
      </select></label>
      <button className="h-10 rounded-md border bg-card px-4 font-semibold text-primary hover:bg-secondary">Filtrar agenda</button>
      {(filter||inspectorId) && <Link className="py-2 text-primary underline" href={"/vistorias/agenda?semana="+start}>Limpar filtros</Link>}
      {!!queue.total && !onlyQueue && <a href="#sem-horario" className="py-2 text-right font-medium text-primary underline underline-offset-4 sm:ml-auto">{queue.total} sem horário</a>}
    </form>
    {pending && <p className="mb-3 text-sm">Inclui visitas agendadas na semana e solicitações que aguardam data ou reagendamento.</p>}
    {!onlyQueue && <>
      <nav aria-label="Semana da agenda" className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarDays aria-hidden className="size-5 text-primary"/>
          {range.formatRange(week[0].date,week[6].date)}
          <span className="text-sm font-normal text-muted-foreground">· {total} {total===1?"visita":"visitas"}</span>
        </h2>
        <div className="flex items-center gap-1.5">
          <Link href={"/vistorias/agenda?semana="+addDays(start,-7)+suffix} aria-label="Semana anterior" title="Semana anterior" className={navButton}><ChevronLeft aria-hidden/></Link>
          <Link href={"/vistorias/agenda?semana="+weekOf(today)+suffix} className={navButton}>Esta semana</Link>
          <Link href={"/vistorias/agenda?semana="+addDays(start,7)+suffix} aria-label="Próxima semana" title="Próxima semana" className={navButton}><ChevronRight aria-hidden/></Link>
        </div>
      </nav>
      <div className="mb-5 grid grid-cols-7 overflow-hidden rounded-xl border bg-card shadow-sm">
        {week.map(({day,visits},i)=>{
          const label=<>
            <span className="text-xs font-medium">{["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"][i]}</span>
            <span className="text-lg font-semibold tabular-nums">{day.slice(-2)}</span>
            <span className="text-xs">{visits.length ? <>{visits.length}<span className="hidden sm:inline"> {visits.length===1?"visita":"visitas"}</span></> : "—"}</span>
          </>;
          const style="flex flex-col items-center gap-0.5 py-2 "+(day===today?"bg-primary text-white":visits.length?"bg-secondary text-primary":"text-muted-foreground");
          return visits.length ? <a key={day} className={style+" hover:underline"} href={"#dia-"+day} aria-current={day===today?"date":undefined}>{label}</a>
            : <div key={day} className={style}>{label}</div>;
        })}
      </div>
      {!total && <p className="mb-4 rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">Nenhuma visita nesta semana para os filtros selecionados.</p>}
      {week.filter(d=>d.visits.length).map(({day,date,visits})=>
        <section key={day} id={"dia-"+day} className="mb-6 scroll-mt-20">
          <h2 className="mb-2 font-semibold first-letter:uppercase">{weekday.format(date)}{day===today && <span className="ml-2 text-sm text-primary">Hoje</span>}</h2>
          <InspectionList rows={visits} agenda/>
        </section>
      )}
      {total>500 && <p className="text-sm text-destructive">A semana ultrapassa 500 visitas. Exibindo as primeiras 500.</p>}
    </>}
    {(queue.total>0 || onlyQueue) && <section id="sem-horario" className="scroll-mt-20">
      <h2 className="font-semibold">Sem horário · {queue.total}</h2>
      <p className="mb-3 text-sm text-muted-foreground">Todas as semanas · Não ocupam horário na agenda.</p>
      <InspectionList rows={queue.rows}/>
      {queue.total>500 && <p>Exibindo as primeiras 500 solicitações.</p>}
    </section>}
  </OperationShell>;
}
