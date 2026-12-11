"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { categories, requesterTypes, urgencies } from "@/lib/tickets";
import { mediaAccept, uploadsSchema } from "@/lib/ticket-validation";
import { submitPublicTicket } from "./actions";

const field = "grid gap-1.5 text-sm font-medium";
const control = "min-w-0 rounded-lg border bg-card px-3 py-2.5 text-base focus-visible:outline-ring";

export function PublicIntakeForm() {
  const [state, action, pending] = useActionState(submitPublicTicket, {});
  const [uploadError, setUploadError] = useState(false);
  if (state.protocol) return <section className="rounded-xl border bg-card p-5" aria-live="polite">
    <h2 className="text-xl font-semibold">Chamado recebido</h2>
    <p className="mt-2">Protocolo <strong className="text-primary">{state.protocol}</strong></p>
    <p className="mt-2 text-sm text-muted-foreground">Guarde este número para falar com a imobiliária.</p>
  </section>;
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const files = data.getAll("files").filter((file) => file instanceof File && (file.size || file.name));
      const invalid = !uploadsSchema.safeParse(files).success;
      setUploadError(invalid);
      if (invalid || pending) return;
      if (!files.length) data.delete("files");
      startTransition(() => action(data));
    }} className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={field}>Código do imóvel<Input className="h-10 text-base" name="code" maxLength={80} required /></label>
        <label className={field}>CPF<Input className="h-10 text-base" name="cpf" inputMode="numeric" placeholder="000.000.000-00" maxLength={20} required /></label>
        <label className={field}>Nome completo<Input className="h-10 text-base" name="name" autoComplete="name" minLength={3} maxLength={120} required /></label>
        <label className={field}>Telefone para contato<Input className="h-10 text-base" name="phone" type="tel" autoComplete="tel" maxLength={24} required /></label>
        <div className={field}>
          <label htmlFor="public-requester-type">Vínculo com o imóvel</label>
          <select id="public-requester-type" className={control} name="requesterType" required>
            <option value="">Selecione</option>
            {Object.entries(requesterTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className={field}>
          <label htmlFor="public-category">Categoria</label>
          <select id="public-category" className={control} name="category" required>
            <option value="">Selecione</option>
            {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className={field}>
          <label htmlFor="public-urgency">Urgência</label>
          <select id="public-urgency" className={control} name="urgency" defaultValue="MEDIA">
            {Object.entries(urgencies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>
      <label className={field}>Descrição do problema
        <textarea className={control} name="description" minLength={15} maxLength={4000} rows={4} required />
      </label>
      <label className={field}>Fotos ou vídeos (opcional)
        <Input name="files" type="file" accept={mediaAccept} multiple className="h-auto min-h-10 overflow-hidden py-2" />
      </label>
      <p className="text-xs text-muted-foreground">Até 5 arquivos, com máximo de 10 MB por arquivo e 25 MB no total.</p>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" defaultValue="" />
      {uploadError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">Confira a quantidade e o tamanho dos arquivos.</p>}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="h-11 w-full sm:w-auto">{pending ? "Enviando…" : "Enviar chamado"}</Button>
    </form>
  );
}
