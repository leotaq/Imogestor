"use client";

import { useActionState, useId, useState } from "react";
import { MapPin, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import type { NovabaseProperty } from "@/lib/novabase-catalog";
import { propertyCities } from "@/lib/property-validation";
import { createNovabaseProperty, updateNovabaseProperty, type PropertyActionState } from "@/app/imoveis/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const controlClass = "w-full min-w-0 rounded-lg border bg-card px-3 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm";

export function PropertyEditor({ initial, onSaved, onCancel }: {
  initial?: NovabaseProperty;
  onSaved?: (property: NovabaseProperty) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [state, submit, pending] = useActionState(async (previous: PropertyActionState, form: FormData) => {
    const result = initial
      ? await updateNovabaseProperty(previous, form)
      : await createNovabaseProperty(previous, form);
    if (result.property) onSaved?.(result.property);
    return result;
  }, {});
  const field = (name: string, label: string, value = "", required = false, maxLength = 100) => {
    const fieldId = `${id}-${name}`;
    return <label className="grid gap-1.5 text-sm font-medium" htmlFor={fieldId}>
      {label}
      <Input id={fieldId} className="h-10 text-base" name={name} defaultValue={value} required={required} maxLength={maxLength} />
    </label>;
  };

  return <form action={submit} className="space-y-4 rounded-lg border bg-background p-4">
    {initial && <input type="hidden" name="id" value={initial.id} />}
    <div className="grid gap-3 sm:grid-cols-2">
      {field("code", "COD do imóvel", initial?.code ?? "", true, 80)}
      {field("street", "Logradouro", initial?.street ?? "", true, 120)}
      {field("number", "Número", initial?.number ?? "", false, 30)}
      {field("complement", "Complemento", initial?.complement ?? "", false, 100)}
      {field("neighborhood", "Bairro", initial?.neighborhood ?? "", false, 100)}
      <label className="grid gap-1.5 text-sm font-medium" htmlFor={`${id}-city`}>
        Cidade
        <select id={`${id}-city`} name="city" defaultValue={initial?.city ?? ""} required className={controlClass}>
          <option value="">Selecione a cidade</option>
          {propertyCities.map((city) => <option key={city} value={city}>{city}</option>)}
        </select>
      </label>
    </div>
    <p className="text-xs text-muted-foreground">O cadastro é salvo em <code>public.properties</code> e fica disponível também no outro projeto que usa o novabase.</p>
    {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">{state.error}</p>}
    {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-primary">{state.success}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={pending}>{pending ? "Salvando…" : initial ? "Salvar alterações" : "Cadastrar imóvel"}</Button>
      {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>}
    </div>
  </form>;
}

export function PropertyFormSection({ initial }: { initial: NovabaseProperty }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return <section className="mb-5 rounded-xl border bg-card p-5 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><MapPin aria-hidden className="size-5 text-primary"/>Cadastro compartilhado</h2>
        {(initial.neighborhood || initial.complement) && <p className="mt-1 text-sm">{[initial.neighborhood,initial.complement].filter(Boolean).join(" · ")}</p>}
        <p className="mt-1 text-xs text-muted-foreground">As alterações neste imóvel aparecem nos dois projetos.</p>
      </div>
      <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}><Pencil aria-hidden/>{open ? "Fechar edição" : "Editar imóvel"}</Button>
    </div>
    {open && <div className="mt-4"><PropertyEditor initial={initial} onSaved={() => router.refresh()} /></div>}
  </section>;
}
