"use client";

import { useRef, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateTime } from "@/lib/tickets";
import type { ProviderInvitation } from "@/lib/provider-invitations";

function InvitationRow({ invitation }: { invitation: ProviderInvitation }) {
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
        {invitation.whatsapp && <a href={invitation.whatsapp} target="_blank" rel="noreferrer"
          className={buttonVariants({ variant: "outline", size: "sm" })}>
          <MessageCircle aria-hidden="true" /> Abrir WhatsApp
        </a>}
      </div>
      {feedback && <p role="status" className="text-xs text-primary">{feedback}</p>}
    </div>}
  </li>;
}

export function ProviderInvitationList({ invitations }: { invitations: ProviderInvitation[] }) {
  return <div className="space-y-2">
    <h3 className="text-sm font-semibold">Prestadores convidados</h3>
    {invitations.length ? <ul aria-label="Prestadores convidados" className="space-y-2">
      {invitations.map((invitation) => <InvitationRow key={invitation.id} invitation={invitation} />)}
    </ul> : <p className="text-sm text-muted-foreground">Nenhum prestador convidado para esta cotação.</p>}
  </div>;
}
