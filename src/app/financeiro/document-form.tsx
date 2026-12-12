"use client";

import { useActionState } from "react";
import { recordDocument } from "./actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function DocumentForm({ id, version, done }: { id: string; version: string; done: boolean }) {
  const [state, action, pending] = useActionState(recordDocument, {});
  return <form action={action} className="flex flex-wrap items-center gap-2">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="version" value={version} />
    {!done && <Input name="reference" required maxLength={100} aria-label="Número ou referência" placeholder="Número ou referência" className="w-48 max-w-full" />}
    <Button variant="outline" disabled={pending}>{pending ? "Salvando…" : done ? "Reabrir pendência" : "Registrar recebimento"}</Button>
    {state.error && <span className="text-xs text-destructive" role="alert">{state.error}</span>}
  </form>;
}
