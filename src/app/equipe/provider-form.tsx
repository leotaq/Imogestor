"use client";

import { useActionState } from "react";
import { minPasswordLength, maxPasswordLength } from "@/lib/credentials";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createProvider } from "./actions";

export function ProviderForm() {
  const [state, action, pending] = useActionState(createProvider, {});
  return <details className="mb-5 rounded-xl border bg-card p-4 sm:p-5">
    <summary className="cursor-pointer font-semibold">Habilitar um prestador</summary>
    <form action={action} className="mt-4 grid max-w-xl gap-3">
      <label className="grid gap-1.5 text-sm font-medium">Nome do prestador<Input name="name" required minLength={3} maxLength={120} /></label>
      <label className="grid gap-1.5 text-sm font-medium">
        Telefone (WhatsApp)
        <Input name="phone" type="tel" autoComplete="tel" placeholder="(51) 99999-9999" required maxLength={40} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Senha inicial
        <Input name="password" type="password" autoComplete="new-password" required minLength={minPasswordLength} maxLength={maxPasswordLength} />
        <span className="text-xs font-normal text-muted-foreground">Mínimo de {minPasswordLength} caracteres.</span>
      </label>
      <div><Button type="submit" disabled={pending}>Habilitar prestador</Button></div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-primary">{state.success}</p>}
    </form>
  </details>;
}
