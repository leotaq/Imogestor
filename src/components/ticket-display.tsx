import { PropertyCode } from "@/components/property-code";
import Link from "next/link";
import { ChevronRight, Clock3 } from "lucide-react";
import type { Urgency } from "@/generated/prisma/enums";
import type { TicketSummary } from "@/lib/ticket-queries";
import { categories, closedStatuses, dateTime, shortDate, statusLabel, statusTones, urgencies } from "@/lib/tickets";
import { cn } from "@/lib/utils";

export function StatusBadge(props: Pick<TicketSummary, "covered" | "status" | "ownerCompleted" | "paid">) {
  return <span className={cn("inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-semibold", statusTones[props.status])}>
    {statusLabel(props)}
  </span>;
}

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
    urgency === "EMERGENCIAL" ? "bg-red-50 text-red-800" : urgency === "ALTA" ? "bg-amber-50 text-amber-900" : "bg-secondary text-muted-foreground")}>
    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> {urgencies[urgency]}
  </span>;
}

export function TicketDeadline({ ticket, now }: { ticket: Pick<TicketSummary, "status" | "slaDeadline">; now: number }) {
  const overdue = !closedStatuses.includes(ticket.status) && ticket.slaDeadline.getTime() < now;
  const difference = Math.abs(ticket.slaDeadline.getTime() - now) / 3_600_000;
  const hours = overdue ? Math.floor(difference) : Math.ceil(difference);
  const elapsed = hours === 0 ? "menos de 1 h" : hours < 24 ? hours + " h" : Math.floor(hours / 24) + " d";
  return <span title={dateTime.format(ticket.slaDeadline)} className={cn(
    "inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap", overdue ? "text-destructive" : "text-muted-foreground",
  )}>
    <Clock3 className="size-3.5" aria-hidden="true" />
    {closedStatuses.includes(ticket.status) ? "Encerrada" : overdue ? "Atraso de " + elapsed : hours <= 24 ? "Vence em até " + hours + " h" : shortDate.format(ticket.slaDeadline)}
  </span>;
}

export function ManagerLabel({ ticket }: { ticket: TicketSummary }) {
  return <>
    {ticket.internal && <span className="mt-1 block text-xs font-medium">Ordem interna</span>}
    {ticket.managerName && <span className="mt-1 block break-words text-xs font-medium text-primary">
      {ticket.managerName === "Sem responsável" ? ticket.managerName : "Gestor · " + ticket.managerName}
    </span>}
    {ticket.warrantyPending && <Link href={"/ordens/"+ticket.id+"#garantias"} className="mt-1 inline-block rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900 hover:underline">Conferir garantia</Link>}
  </>;
}

export function TicketTable({ tickets, now, compact = false }: { tickets: TicketSummary[]; now: number; compact?: boolean }) {
  if (!tickets.length) return <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nenhuma ordem encontrada.</p>;
  return (
    <div className="@container">
      <table className="hidden w-full text-left text-sm @[680px]:table">
        <thead className="border-y bg-secondary/50 text-xs font-medium text-muted-foreground">
          <tr>
            <th scope="col" className="px-5 py-3">Ordem de serviço</th>
            <th scope="col" className="px-3 py-3">Status</th>
            {!compact && <th scope="col" className="px-3 py-3">Urgência</th>}
            <th scope="col" className="px-3 py-3">Prazo SLA</th>
            <th scope="col" className="px-5 py-3"><span className="sr-only">Abrir</span></th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => <tr key={ticket.id} className="border-b last:border-0 hover:bg-secondary/50">
            <td className="px-5 py-3">
              <Link href={`/ordens/${ticket.id}`} className="font-semibold text-primary hover:underline">{ticket.protocol}</Link>
              <span className="mt-0.5 block break-words text-xs text-muted-foreground"><PropertyCode code={ticket.property.code}/> {ticket.property.title} · {categories[ticket.category]}</span>
              <ManagerLabel ticket={ticket} />
            </td>
            <td className="px-3 py-3"><StatusBadge covered={ticket.covered} status={ticket.status} ownerCompleted={ticket.ownerCompleted} paid={ticket.paid} /></td>
            {!compact && <td className="px-3 py-3"><UrgencyBadge urgency={ticket.urgency} /></td>}
            <td className="px-3 py-3"><TicketDeadline ticket={ticket} now={now} /></td>
            <td className="px-5 py-3 text-right">
              <Link href={`/ordens/${ticket.id}`} className="inline-flex rounded p-2 text-muted-foreground hover:text-primary" aria-label={`Abrir ${ticket.protocol}`}>
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            </td>
          </tr>)}
        </tbody>
      </table>
      <ul className="divide-y border-t @[680px]:hidden">
        {tickets.map((ticket) => <li key={ticket.id}>
          <div className="space-y-2 px-4 py-3 hover:bg-secondary/50">
            <Link href={`/ordens/${ticket.id}`} className="block space-y-2">
            <span className="flex items-center justify-between gap-2 text-sm font-semibold text-primary">
              {ticket.protocol} <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            </span>
            <span className="block text-sm"><PropertyCode code={ticket.property.code}/> {ticket.property.title}</span>
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge covered={ticket.covered} status={ticket.status} ownerCompleted={ticket.ownerCompleted} paid={ticket.paid} />
              <UrgencyBadge urgency={ticket.urgency} />
              <TicketDeadline ticket={ticket} now={now} />
            </span>
            </Link>
            <ManagerLabel ticket={ticket} />
          </div>
        </li>)}
      </ul>
    </div>
  );
}
