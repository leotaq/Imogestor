"use client";

import { useActionState, useState } from "react";
import { Copy, Link2, Send, UserPlus } from "lucide-react";
import { inviteProvider, publishQuotes, submitQuote } from "@/app/ordens/cotacoes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateTime, currency } from "@/lib/tickets";
import type { ActionFeedback } from "@/lib/ticket-write";

export type DisplayQuote = {
  id: string; provider: string; labor: string; material: string; total: string;
  estimatedDays: number; warrantyDays: number; description: string; status: string;
};

const quoteLabels: Record<string, string> = {
  PENDENTE: "Recebido", ENVIADO_PROPRIETARIO: "Enviado ao proprietário",
  APROVADO: "Aprovado", RECUSADO: "Recusado",
};
const selectClass = "w-full rounded-lg border bg-card px-3 py-2.5 text-sm focus-visible:outline-ring";
const labelClass = "grid gap-1.5 text-sm font-medium";

function Feedback({ feedback }: { feedback: ActionFeedback }) {
  if (feedback.error) return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">{feedback.error}</p>;
  return feedback.success ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-primary">{feedback.success}</p> : null;
}

export function QuoteCard({ quote, showStatus = true }: { quote: DisplayQuote; showStatus?: boolean }) {
  return <article className="min-w-0 rounded-xl border p-4">
    <div className="flex flex-wrap justify-between gap-2">
      <h3 className="font-semibold">{quote.provider}</h3>
      {showStatus && <span className="text-xs font-medium text-primary">{quoteLabels[quote.status]}</span>}
    </div>
    <p className="mt-2 text-xl font-semibold">{currency.format(Number(quote.total))}</p>
    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
      <div><dt className="text-muted-foreground">Mão de obra</dt><dd>{currency.format(Number(quote.labor))}</dd></div>
      <div><dt className="text-muted-foreground">Materiais</dt><dd>{currency.format(Number(quote.material))}</dd></div>
      <div><dt className="text-muted-foreground">Prazo estimado</dt><dd>{quote.estimatedDays} dia(s)</dd></div>
      <div><dt className="text-muted-foreground">Garantia</dt><dd>{quote.warrantyDays} dia(s)</dd></div>
    </dl>
    <p className="mt-3 border-t pt-3 text-sm break-words whitespace-pre-wrap">{quote.description}</p>
  </article>;
}

export function InviteForm({ id, providers }: { id: string; providers: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(inviteProvider, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="cotacao-prestador" className={labelClass}>Prestador</label>
      <select id="cotacao-prestador" name="provider" className={selectClass} required>
        <option value="">Selecione um prestador</option>
        {providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
      </select>
      <Feedback feedback={state} />
      <Button disabled={pending} type="submit" variant="outline"><UserPlus aria-hidden="true" /> {pending ? "Gerando…" : "Gerar convite"}</Button>
    </form>
  );
}

export function ProviderQuoteForm({ id, quote }: { id: string; quote?: DisplayQuote }) {
  const [state, action, pending] = useActionState(submitQuote, {});
  const [labor, setLabor] = useState(quote?.labor ?? "");
  const [material, setMaterial] = useState(quote?.material ?? "");
  const values = [labor, material].map(v => v.trim());
  const valid = values.every(v => /^\d{1,9}(?:[,.]\d{1,2})?$/.test(v));
  const total = values.reduce((n, v) => n + Math.round(Number(v.replace(",", ".")) * 100), 0);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>Mão de obra (R$)<Input name="labor" inputMode="decimal" value={labor} onChange={e => setLabor(e.target.value)} placeholder="0,00" required /></label>
        <label className={labelClass}>Materiais (R$)<Input name="material" inputMode="decimal" value={material} onChange={e => setMaterial(e.target.value)} placeholder="0,00" required /></label>
        <label className={labelClass}>Prazo estimado (dias)<Input name="estimatedDays" type="number" min={1} max={3650} defaultValue={quote?.estimatedDays} required /></label>
        <label className={labelClass}>Garantia (dias)<Input name="warrantyDays" type="number" min={0} max={3650} defaultValue={quote?.warrantyDays} required /></label>
      </div>
      <output className="block rounded-lg bg-secondary p-3 text-sm font-semibold text-primary">
        {valid && total > 0 ? "Total do orçamento · " + currency.format(total / 100) : "Informe os dois valores. Use 0,00 quando não houver custo."}
      </output>
      <label className={labelClass}>Serviços e materiais incluídos
        <textarea name="description" minLength={10} maxLength={2000} rows={3} required defaultValue={quote?.description} className={selectClass} />
      </label>
      <Feedback feedback={state} />
      <Button type="submit" disabled={pending || !valid || total <= 0}><Send aria-hidden="true" /> {pending ? "Enviando…" : quote ? "Revisar orçamento" : "Enviar orçamento"}</Button>
    </form>
  );
}

export function PublishQuoteForm({ id, quotes, recipient }: { id: string; quotes: DisplayQuote[]; recipient?: string | null }) {
  const [state, action, pending] = useActionState(publishQuotes, {});
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">Orçamentos para o proprietário</legend>
        {quotes.map((quote) => <label key={quote.id} className="flex gap-2 text-sm">
          <input type="checkbox" name="quotes" value={quote.id} defaultChecked={quote.status === "ENVIADO_PROPRIETARIO" || quotes.length === 1} className="accent-primary" />
          <span>{quote.provider} · {currency.format(Number(quote.total))}</span>
        </label>)}
      </fieldset>
      <label className={labelClass}>Nome do proprietário
        <Input name="recipient" defaultValue={recipient ?? ""} minLength={3} maxLength={120} required />
      </label>
      <Button type="submit" disabled={pending}><Link2 aria-hidden="true" /> {pending ? "Gerando…" : "Gerar link de aprovação"}</Button>
      <Feedback feedback={state} />
      {state.link && <div className="space-y-2 rounded-lg bg-secondary p-3">
        <label className={labelClass}>Link de aprovação<Input readOnly value={state.link} onFocus={(event) => event.currentTarget.select()} /></label>
        {state.expires && <p className="text-xs text-muted-foreground">Válido até {dateTime.format(new Date(state.expires))}. Envie somente ao proprietário.</p>}
        <Button type="button" variant="outline" onClick={async () => {
          if (!state.link) return;
          try { await navigator.clipboard.writeText(state.link); setCopied(true); } catch { setCopied(false); }
        }}><Copy aria-hidden="true" /> {copied ? "Copiado" : "Copiar link"}</Button>
      </div>}
    </form>
  );
}
