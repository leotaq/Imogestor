"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, GripVertical } from "lucide-react";
import type { TicketStatus } from "@/generated/prisma/enums";
import type { TicketSummary } from "@/lib/ticket-queries";
import { categories, shortDate, statuses, statusTones } from "@/lib/tickets";
import { cn } from "@/lib/utils";
import { TicketDeadline, UrgencyBadge } from "@/components/ticket-display";
import { transitionTicket } from "@/app/ordens/actions";

type BoardTicket = TicketSummary & { boardStatus: TicketStatus; destinations: TicketStatus[] };
export type BoardColumn = { status: TicketStatus; tickets: BoardTicket[]; total: number };

export function Kanban({ columns, now }: { columns: BoardColumn[]; now: number }) {
  const [draggedId, setDraggedId] = useState<string>();
  const [hover, setHover] = useState<TicketStatus>();
  const [feedback, setFeedback] = useState<{ success?: string; error?: string }>({});
  const [pending, startTransition] = useTransition();

  const dragged = columns.flatMap(({ tickets }) => tickets).find(({ id }) => id === draggedId);

  function move(ticket: BoardTicket, to: TicketStatus) {
    if (pending || !ticket.destinations.includes(to) || to === "CANCELADO") return;
    setFeedback({});
    startTransition(async () => {
      const form = new FormData();
      form.set("id", ticket.id);
      form.set("from", ticket.status);
      form.set("to", to);
      try {
        setFeedback(await transitionTicket({}, form));
      } catch {
        setFeedback({ error: "Não foi possível mover a ordem. Tente novamente." });
      }
    });
  }

  return (
    <div>
      {feedback.error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-destructive">{feedback.error}</p>}
      <div aria-live="polite" className="sr-only">{pending ? "Atualizando o quadro…" : feedback.success}</div>
      <div tabIndex={0} role="region" aria-label="Quadro de ordens de serviço" className="flex snap-x gap-4 overflow-x-auto pb-4 focus-visible:outline-ring">
        {columns.map(({ status, tickets, total }) => {
          const droppable = !pending && status !== "CANCELADO" && dragged?.destinations.includes(status);
          return (
            <section key={status} aria-label={statuses[status]} className={cn(
              "w-[min(17rem,82vw)] shrink-0 snap-start rounded-xl border bg-secondary/65 p-3",
              hover === status && droppable && "border-ring bg-[#e0eee2] ring-1 ring-ring",
            )}
              onDragOver={(event) => {
                if (droppable) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setHover(status); }
              }}
              onDragLeave={(event) => {
                if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setHover(undefined);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (droppable && dragged) move(dragged, status);
                setDraggedId(undefined);
                setHover(undefined);
              }}>
              <h2 className="flex min-h-11 items-start justify-between gap-2 pb-3 text-sm font-semibold">
                {statuses[status]} <span className={cn("rounded-md px-2 py-0.5 text-xs tabular-nums", statusTones[status])}>{total}</span>
              </h2>
              <ul className="space-y-3">
                {tickets.map((ticket) => {
                  const next = ticket.destinations.find((destination) => destination !== "CANCELADO");
                  return <li key={ticket.id} draggable={Boolean(next) && !pending}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", ticket.id);
                      setDraggedId(ticket.id);
                    }}
                    onDragEnd={() => { setDraggedId(undefined); setHover(undefined); }}
                    className={cn("space-y-3 rounded-lg border bg-card p-3 shadow-xs", next && "lg:cursor-grab")}>
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/ordens/${ticket.id}`} className="text-sm font-bold text-primary hover:underline">{ticket.protocol}</Link>
                      {next && <GripVertical className="mt-0.5 hidden size-4 text-muted-foreground lg:block" aria-hidden="true" />}
                    </div>
                    {ticket.boardStatus !== ticket.status && <p className="text-xs font-medium text-violet-800">Seu orçamento aguarda análise.</p>}
                    <div>
                      <p className="line-clamp-2 text-sm font-medium">{ticket.property.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{categories[ticket.category]}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <UrgencyBadge urgency={ticket.urgency} />
                      <TicketDeadline ticket={ticket} now={now} />
                    </div>
                    {ticket.scheduledStartAt && <p className="text-xs text-muted-foreground">
                      Execução: {shortDate.format(ticket.scheduledStartAt)}{ticket.scheduledEndAt && ticket.scheduledEndAt.getTime() !== ticket.scheduledStartAt.getTime()
                        ? ` – ${shortDate.format(ticket.scheduledEndAt)}` : ""}
                    </p>}
                    {next && <button type="button" disabled={pending} onClick={() => move(ticket, next)}
                      className="flex w-full items-center justify-between gap-1 border-t pt-2 text-left text-xs font-semibold text-primary hover:underline disabled:opacity-50">
                      {statuses[next]} <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                    </button>}
                  </li>;
                })}
              </ul>
              {!tickets.length && <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Sem ordens</p>}
              {total > tickets.length && <Link href={`/ordens?status=${status}`} className="mt-3 block text-xs font-medium text-primary hover:underline">Ver todas as ordens deste status</Link>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
