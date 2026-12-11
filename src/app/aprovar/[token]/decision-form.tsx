"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QuoteCard, type DisplayQuote } from "@/components/quote-forms";
import { decideQuote, type DecisionFeedback } from "./actions";
import { paymentDocuments, responsibilities } from "@/lib/tickets";

export function DecisionForm({ token, quotes, deadline, deadlineLabel, minDate, requestedAt, defaultPayer }: {
  token: string;
  quotes: DisplayQuote[];
  deadline: string;
  deadlineLabel: string;
  minDate: string;
  requestedAt: string;
  defaultPayer: keyof typeof responsibilities | null;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [choice, setChoice] = useState("");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [paymentPayer, setPaymentPayer] = useState(defaultPayer ?? "");
  const [paymentDocument, setPaymentDocument] = useState<keyof typeof paymentDocuments>("SEM_DOCUMENTO");
  const [scheduledStart, setScheduledStart] = useState("");
  const [scheduledEnd, setScheduledEnd] = useState("");
  const [state, action, pending] = useActionState(async (previous: DecisionFeedback, form: FormData) => {
    const result = await decideQuote(previous, form);
    if (result.success) {
      setHidden((ids) => [...ids, String(form.get("quote"))]);
      setChoice("");
      setReason("");
      setScheduledStart("");
      setScheduledEnd("");
    }
    return result;
  }, {});

  if (state.closed) return <p role="status" className="rounded-xl border bg-emerald-50 p-4 font-medium text-primary">{state.success}</p>;

  const visibleQuotes = quotes.filter(({ id }) => !hidden.includes(id));
  const selectedQuote = visibleQuotes.find(({ id }) => id === choice);
  const scheduleExceedsDeadline = Boolean(scheduledEnd && deadline && scheduledEnd > deadline);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-3 text-lg font-semibold">Escolha o orçamento</legend>
        {visibleQuotes.map((quote) => <div key={quote.id} className="space-y-2">
          <label className="flex items-center gap-2 rounded-md bg-secondary p-2 text-sm">
            <input type="radio" name="quote" required value={quote.id} checked={choice === quote.id}
              onChange={() => setChoice(quote.id)} className="accent-primary" />
            Selecionar proposta de {quote.provider}
          </label>
          <QuoteCard quote={quote} showStatus={false} />
        </div>)}
      </fieldset>
      {!visibleQuotes.length && <p className="text-sm text-muted-foreground">Não há propostas disponíveis para decisão.</p>}
      <label className="grid gap-1.5 text-sm font-medium">Seu nome completo
        <Input name="name" minLength={3} maxLength={120} required value={name} onChange={(event) => setName(event.target.value)} className="h-10 text-base" />
      </label>
      {selectedQuote && <fieldset className="space-y-4 rounded-lg border bg-secondary/35 p-4">
        <legend className="px-1 text-sm font-semibold">Se aprovar esta proposta</legend>
        <p className="text-xs text-muted-foreground">A proposta prevê {selectedQuote.estimatedDays} dia(s) de serviço. Defina o período considerando o prazo da solicitação.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">Data de início
            <Input name="scheduledStart" type="date" min={minDate} value={scheduledStart} onChange={(event) => setScheduledStart(event.target.value)} className="h-10 text-base" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Data de término
            <Input name="scheduledEnd" type="date" min={scheduledStart || minDate} value={scheduledEnd} onChange={(event) => setScheduledEnd(event.target.value)} className="h-10 text-base" />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">Solicitado em {requestedAt}. Prazo SLA: {deadlineLabel || "não informado"}.</p>
        {scheduleExceedsDeadline && <p role="status" className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">O término escolhido fica depois do prazo SLA da solicitação.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">Quem será responsável pelo pagamento?
            <select name="paymentPayer" value={paymentPayer} onChange={(event) => setPaymentPayer(event.target.value)} className="h-10 rounded-md border bg-card px-3 text-base focus-visible:outline-ring sm:text-sm">
              <option value="">Selecione</option>
              {Object.entries(responsibilities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Nota ou recibo
            <select name="paymentDocument" value={paymentDocument} onChange={(event) => setPaymentDocument(event.target.value as keyof typeof paymentDocuments)} className="h-10 rounded-md border bg-card px-3 text-base focus-visible:outline-ring sm:text-sm">
              {Object.entries(paymentDocuments).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </fieldset>}
      <label className="grid gap-1.5 text-sm font-medium">Motivo, se desejar recusar
        <textarea name="reason" maxLength={1000} rows={2} value={reason} onChange={(event) => setReason(event.target.value)}
          className="w-full rounded-lg border bg-card p-2.5 text-base focus-visible:outline-ring" />
      </label>
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">{state.error}</p>}
      {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-primary">{state.success}</p>}
      <div className="grid gap-2 sm:flex">
        <Button type="submit" name="decision" value="aprovar" formNoValidate disabled={pending || !choice} className="h-11">Aprovar orçamento</Button>
        <Button type="submit" name="decision" value="recusar" formNoValidate disabled={pending || !choice} variant="outline" className="h-11">Recusar orçamento</Button>
      </div>
    </form>
  );
}
