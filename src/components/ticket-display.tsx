import Link from "next/link";
import { ArrowUpRight, Clock3 } from "lucide-react";
import type { TicketStatus, Urgency } from "@/generated/prisma/enums";
import type { TicketSummary } from "@/lib/ticket-queries";
import { categories, closedStatuses, dateTime, shortDate, statuses, statusTones, urgencies } from "@/lib/tickets";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={cn("inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-xs font-semibold", statusTones[status])}>
    {statuses[status]}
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

export function TicketTable({ tickets, now, compact = false }: { tickets: TicketSummary[]; now: number; compact?: boolean }) {
  if (!tickets.length) return <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nenhuma ordem encontrada.</p>;
  return (
    <div>
      <table className="hidden w-full text-left text-sm md:table">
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
          {tickets.map((ticket) => <tr key={ticket.id} className="border-b last:border-0 hover:bg-secondary/30">
            <td className="px-5 py-3">
              <Link href={`/ordens/${ticket.id}`} className="font-semibold text-primary hover:underline">{ticket.protocol}</Link>
              <span className="mt-0.5 block break-words text-xs text-muted-foreground">{ticket.property.title} · {categories[ticket.category]}</span>
            </td>
            <td className="px-3 py-3"><StatusBadge status={ticket.status} /></td>
            {!compact && <td className="px-3 py-3"><UrgencyBadge urgency={ticket.urgency} /></td>}
            <td className="px-3 py-3"><TicketDeadline ticket={ticket} now={now} /></td>
            <td className="px-5 py-3 text-right">
              <Link href={`/ordens/${ticket.id}`} className="inline-flex rounded p-1 text-muted-foreground hover:text-primary" aria-label={`Abrir ${ticket.protocol}`}>
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </td>
          </tr>)}
        </tbody>
      </table>
      <ul className="divide-y border-t md:hidden">
        {tickets.map((ticket) => <li key={ticket.id}>
          <Link href={`/ordens/${ticket.id}`} className="block space-y-2 px-4 py-3 hover:bg-secondary/30">
            <span className="flex items-center justify-between gap-2 text-sm font-semibold text-primary">
              {ticket.protocol} <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
            </span>
            <span className="block text-sm">{ticket.property.title}</span>
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge status={ticket.status} />
              <UrgencyBadge urgency={ticket.urgency} />
              <TicketDeadline ticket={ticket} now={now} />
            </span>
          </Link>
        </li>)}
      </ul>
    </div>
  );
}
