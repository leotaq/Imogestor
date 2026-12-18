"use client";

import { useState, useTransition } from "react";
import { CalendarDays, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { trackTickets } from "./actions";

export function TrackingForm() {
  const [result, setResult] = useState<Awaited<ReturnType<typeof trackTickets>>>();
  const [pending, start] = useTransition();
  const tickets = result?.tickets;
  if (tickets) return <section aria-live="polite">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{tickets.length === 1 ? "1 chamado aberto" : tickets.length + " chamados abertos"}</h2>
      <Button variant="outline" onClick={() => setResult(undefined)}>Nova consulta</Button>
    </div>
    {!tickets.length && <p className="rounded-xl border bg-card p-5 text-sm">Nenhum chamado aberto encontrado com esses dados. Confira o telefone e o CPF. Para chamados antigos ou registrados pela equipe, fale com a imobiliária.</p>}
    <ul className="space-y-3">{tickets.map(ticket => <li key={ticket.protocol} className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{ticket.category}</h3>
        <span className="rounded-lg bg-secondary px-3 py-1 text-sm font-medium text-primary">{ticket.status}</span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{ticket.protocol} · Aberto em {ticket.opened}</p>
      {ticket.schedule && <p className="mt-3 flex items-center gap-2 border-t pt-3 text-sm"><CalendarDays className="size-4" />Período agendado · {ticket.schedule}</p>}
    </li>)}</ul>
  </section>;

  return <form method="post" autoComplete="off" className="grid gap-5 rounded-xl border bg-card p-5 shadow-sm sm:p-6"
    onSubmit={event => {
      event.preventDefault();
      if (pending) return;
      const data = new FormData(event.currentTarget);
      start(async () => {
        try { setResult(await trackTickets(data)); }
        catch { setResult({ error: "Não foi possível consultar agora. Tente novamente." }); }
      });
    }}>
    <label className="grid gap-2 text-sm font-medium">Telefone com DDD
      <Input className="h-11 text-base" type="tel" name="phone" placeholder="(51) 99999-9999" maxLength={40} required readOnly={pending} />
    </label>
    <label className="grid gap-2 text-sm font-medium">CPF informado na abertura
      <Input className="h-11 text-base" name="cpf" inputMode="numeric" placeholder="000.000.000-00" maxLength={20} required readOnly={pending} />
    </label>
    {result?.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
    <Button type="submit" disabled={pending} className="h-11"><Search />{pending ? "Consultando…" : "Consultar chamados"}</Button>
  </form>;
}
