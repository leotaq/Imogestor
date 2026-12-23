"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { reviewWarranty } from "@/app/ordens/garantia";

export function WarrantyReview({id,item,reviewed}:{id:string;item:string;reviewed:boolean}){
  const [state,submit,pending]=useActionState(reviewWarranty,{});
  return <form action={submit} className="mt-3 grid gap-2">
    <input type="hidden" name="id" value={id}/>
    <input type="hidden" name="key" value={item}/>
    <input type="hidden" name="intent" value={reviewed?"reopen":"review"}/>
    {!reviewed && <label className="grid gap-1 font-medium">Observação interna (opcional)
      <textarea name="note" rows={2} maxLength={500} placeholder="Ex. O prestador vai verificar a cobertura na sexta-feira."
        className="w-full rounded-md border bg-background p-2 font-normal"/></label>}
    <Button disabled={pending} className="w-fit max-w-full" variant={reviewed?"ghost":"default"}>{reviewed?"Reabrir conferência":"Marcar como conferida"}</Button>
    {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
    {state.success && <p role="status" className="text-primary">{state.success}</p>}
  </form>;
}
