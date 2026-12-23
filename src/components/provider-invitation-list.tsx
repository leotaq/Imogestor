"use client";

import Link from "next/link";
import { revokeInvitation } from "@/app/ordens/cotacoes";
import { useActionState, useRef, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateTime } from "@/lib/tickets";
import type { ProviderInvitation } from "@/lib/provider-invitations";

function InvitationRow({ invitation, orderId, canRevoke }: { canRevoke:boolean; invitation: ProviderInvitation; orderId?: string }) {
  const [result,revoke,pending]=useActionState(revokeInvitation,{});
  const field = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState("");

  async function copyLink() {
    if (!invitation.link) return;
    try {
      const link = new URL(invitation.link, window.location.origin).href;
      await navigator.clipboard.writeText(link);
      setFeedback("Link copiado.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback("Link selecionado. Copie para compartilhar.");
    }
  }

  return <li className="min-w-0 rounded-lg border p-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold break-words">{invitation.name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{dateTime.format(new Date(invitation.createdAt))}</p>
      </div>
      <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
        {!invitation.link ? "Convite encerrado" : invitation.hasQuote ? "Orçamento recebido" : "Aguardando orçamento"}
      </span>
    </div>
    {invitation.link && <div className="mt-3 space-y-2">
      <Input ref={field} readOnly value={invitation.link} aria-label={`Link do convite de ${invitation.name}`}
        onFocus={(event) => event.currentTarget.select()} className="text-xs" />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copyLink}><Copy aria-hidden="true" /> Copiar link</Button>
        {orderId && !invitation.hasQuote && <Link className={buttonVariants({variant:"outline",size:"sm"})}
          href={"/ordens/"+orderId+"/comunicacao?convite="+invitation.id}>
          <MessageCircle aria-hidden="true" /> Preparar WhatsApp
        </Link>}
      </div>
      {orderId && canRevoke && !invitation.hasQuote && <details className="pt-1 text-sm">
        <summary className="cursor-pointer font-medium text-destructive">Revogar convite de {invitation.name}</summary>
        <form action={revoke} className="mt-2 grid gap-2 rounded-lg bg-secondary p-3">
          <p>O link e a pendência deste prestador serão encerrados. Um novo convite terá outro link.</p>
          <input type="hidden" name="id" value={orderId}/>
          <input type="hidden" name="provider" value={invitation.providerId}/>
          <input type="hidden" name="invitation" value={invitation.id}/>
          <label>Motivo da revogação<Input name="reason" required minLength={5} maxLength={300}/></label>
          <Button disabled={pending} variant="outline">Confirmar revogação</Button>
          {result.error && <p role="alert">{result.error}</p>}
        </form>
      </details>}
      {feedback && <p role="status" className="text-xs text-primary">{feedback}</p>}
    </div>}
  </li>;
}

export function ProviderInvitationList({ invitations, orderId, canRevoke }: { canRevoke:boolean; invitations: ProviderInvitation[]; orderId?: string }) {
  const [waitingOnly, setWaitingOnly] = useState(false);
  const waiting = invitations.filter(item => item.link && !item.hasQuote);
  const filtered = waitingOnly && waiting.length ? waiting : invitations;
  return <div className="space-y-2">
    <h3 className="text-sm font-semibold">Prestadores convidados</h3>
    {invitations.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span>{invitations.filter(item => item.hasQuote).length} de {invitations.length} responderam</span>
      {waiting.length > 0 && <Button type="button" variant="outline" aria-pressed={waitingOnly} onClick={() => setWaitingOnly(!waitingOnly)}>
        {waitingOnly ? "Ver todos" : "Aguardando resposta · " + waiting.length}
      </Button>}
    </div>}
    {invitations.length ? <ul aria-label="Prestadores convidados" className="space-y-2">
      {filtered.map((invitation) => <InvitationRow key={invitation.id} invitation={invitation} orderId={orderId} canRevoke={canRevoke} />)}
    </ul> : <p className="text-sm text-muted-foreground">Nenhum prestador convidado para esta cotação.</p>}
  </div>;
}
