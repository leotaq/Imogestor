"use client";

import { useActionState } from "react";
import { UserCheck, ArrowRightLeft } from "lucide-react";
import { changeManager } from "@/app/ordens/atribuicao";
import { Button } from "./ui/button";

export function AssignmentForm({ id, revision, managers }: {
  id: string; revision?: string; managers: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(changeManager, {});
  if (revision && !managers.length) return <p className="text-sm text-muted-foreground">Nenhum outro gestor patrimonial ativo.</p>;
  return <form action={action} className="grid gap-3 text-sm">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="intent" value={revision ? "transfer" : "claim"} />
    {revision ? <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-medium text-primary">Transferir responsabilidade</summary>
      <input type="hidden" name="revision" value={revision} />
      <label className="mt-3 grid gap-1">Novo gestor
        <select required name="managerId" className="h-10 min-w-0 rounded-md border bg-card px-2">
          <option value="">Selecione um gestor</option>
          {managers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>
      <label className="my-3 grid gap-1">Justificativa
        <textarea required name="reason" rows={3} maxLength={500} className="rounded-md border p-2" />
      </label>
      <p className="mb-3 text-xs text-muted-foreground">A transferência é imediata. A justificativa fica no histórico interno.</p>
      <Button disabled={pending}><ArrowRightLeft />{pending ? "Transferindo…" : "Confirmar transferência"}</Button>
    </details> : <Button disabled={pending}><UserCheck />{pending ? "Assumindo…" : "Assumir ordem"}</Button>}
    {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
    {state.success && <p role="status">{state.success}</p>}
  </form>;
}
