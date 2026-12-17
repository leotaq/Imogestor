"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requesterTypes } from "@/lib/tickets";
import type { ContactRow } from "@/lib/contacts";
import { saveContact } from "./actions";

export function ContactEditor({ contact, ticket, kind, name, phone }: {
  contact?: ContactRow; ticket?: string; kind?: ContactRow["kind"]; name?: string; phone?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const title = ticket ? "Salvar solicitante em Pessoas" : contact ? "Editar contato" : "Adicionar contato";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      try {
        const result = await saveContact({}, form);
        if (result.error) return setError(result.error);
        setNotice(result.success ?? "");
        setOpen(false);
      } catch { setError("Não foi possível salvar. Tente novamente."); }
    });
  }
  return <Dialog.Root open={open} onOpenChange={value => { if (!pending) { setError(""); setNotice(""); setOpen(value); } }}>
    <Dialog.Trigger asChild><Button variant={ticket || contact ? "outline" : "default"}>{title}</Button></Dialog.Trigger>
    {notice && <span role="status" className="text-xs text-primary">{notice}</span>}
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
      <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl bg-card p-5">
        <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
        <Dialog.Description className="my-3 text-sm text-muted-foreground">{contact ? "Os dados das ordens anteriores serão preservados." : "O contato poderá ser usado em outras ordens, sem criar uma conta de acesso."}</Dialog.Description>
        <form onSubmit={submit} className="grid gap-4 text-sm">
          {ticket && <input type="hidden" name="ticket" value={ticket} />}
          {contact && <><input type="hidden" name="id" value={contact.id} /><input type="hidden" name="version" value={contact.version} /></>}
          {kind ? <><strong>{requesterTypes[kind]}</strong><input type="hidden" name="kind" value={kind} /></>
            : <label>Vínculo<select name="kind" required defaultValue="" className="mt-1 h-11 w-full rounded-md border px-2">
                <option value="">Selecione</option><option value="INQUILINO">Inquilino</option><option value="PROPRIETARIO">Proprietário</option>
              </select></label>}
          <label className="grid gap-1">Nome completo<Input name="name" defaultValue={contact?.name ?? name} required minLength={3} maxLength={120} /></label>
          <label className="grid gap-1">WhatsApp com DDD<Input name="phone" type="tel" defaultValue={contact?.phone ?? phone} required maxLength={40} /></label>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <div className="flex justify-end gap-2"><Dialog.Close asChild><Button variant="outline" type="button" disabled={pending}>Cancelar</Button></Dialog.Close>
            <Button disabled={pending}>{pending ? "Salvando…" : "Salvar contato"}</Button></div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
