import { PropertyCode } from "@/components/property-code";
import Link from "next/link";
import { icons } from "./icons";
import { ChevronRight, UserRound } from "lucide-react";
import { inspectionTypes } from "@/lib/inspections";
import type { inspectionRows } from "@/lib/inspection-queries";
import { Badge } from "./status";


const timeZone = "America/Sao_Paulo";
const date = new Intl.DateTimeFormat("pt-BR", { timeZone, day:"2-digit", month:"short", year:"numeric" });
const time = new Intl.DateTimeFormat("pt-BR", { timeZone, hour:"2-digit", minute:"2-digit" });
const standardColumns = "@[840px]:grid-cols-[1.15fr_1.35fr_1fr_13rem_1rem] @[840px]:items-center @[840px]:gap-4";
type Rows = Awaited<ReturnType<typeof inspectionRows>>["rows"];

export function InspectionList({ rows, agenda = false, history = false }: { rows: Rows; agenda?: boolean; history?: boolean }) {
  const columns = agenda
    ? "@[840px]:grid-cols-[7.5rem_1fr_1.25fr_13rem_1rem] @[840px]:items-center @[840px]:gap-4"
    : standardColumns;
  if (!rows.length) return <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Nenhuma vistoria nesta seleção.</p>;
  return <div className="@container">
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div aria-hidden className={`hidden border-b bg-secondary/70 px-5 py-3 text-xs font-semibold text-muted-foreground @[840px]:grid ${columns}`}>
        <span>Vistoria</span><span>Imóvel e vistoriador</span><span className={agenda ? "order-first" : ""}>{agenda ? "Horário" : history ? "Horário previsto" : "Data e horário"}</span><span>{history?"Resultado e atualização":"Situação"}</span>
      </div>
      <ul className="divide-y">
        {rows.map(r => {
          const Icon = icons[r.type];
          return <li key={r.id}>
            <Link href={"/vistorias/"+r.id} className={`group relative grid gap-3 px-5 py-4 text-sm transition-colors hover:bg-secondary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @[490px]:grid-cols-2 ${columns}`}>
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><Icon aria-hidden className="size-5"/></span>
                <div>
                  <p className="font-semibold group-hover:text-primary">{inspectionTypes[r.type]}</p>
                  <p className="mt-1 text-xs tabular-nums text-muted-foreground">{r.protocol}</p>
                  {r.priority && <p className="mt-1 text-xs font-semibold text-destructive">Prioridade alta</p>}
                </div>
              </div>
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-medium">{r.property ? <><PropertyCode code={r.property.code}/> {r.property.address}</> : "Imóvel indisponível no cadastro"}</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><UserRound aria-hidden className="size-3.5 shrink-0"/>{r.inspectorName??"Sem vistoriador"}</p>
              </div>
              <div className={agenda ? "order-first font-semibold tabular-nums text-primary" : "tabular-nums"}>
                {r.scheduledStart ? <>
                  {!agenda && <p className="font-medium">{date.format(r.scheduledStart)}</p>}
                  <p className={agenda ? "text-sm" : "mt-1 text-xs text-muted-foreground"}>{time.format(r.scheduledStart)}{r.scheduledEnd && " – "+time.format(r.scheduledEnd)}</p>
                </> : <p className="text-muted-foreground">Sem horário</p>}
                {r.desiredBy && <p className="mt-1 text-xs text-muted-foreground">Prazo desejado · {date.format(r.desiredBy)}</p>}
              </div>
              <div>
                <Badge status={r.status}/>
                {history && <time className="mt-1.5 block text-xs tabular-nums text-muted-foreground" dateTime={r.updatedAt.toISOString()}>
                  <span className="@[840px]:sr-only">Atualização · </span>{date.format(r.updatedAt)} · {time.format(r.updatedAt)}
                </time>}
              </div>
              <ChevronRight aria-hidden className="absolute right-3 top-5 size-4 text-muted-foreground group-hover:text-primary @[840px]:static"/>
            </Link>
          </li>;
        })}
      </ul>
    </div>
  </div>;
}
