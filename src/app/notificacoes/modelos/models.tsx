"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { templates,templateNames,variables,type Template } from "@/lib/messages";
import { saveTemplate } from "@/app/ordens/whatsapp";

export function Models({models}:{models:typeof templates}) {
  const [state,action,pending]=useActionState(saveTemplate,{});
  return <form action={action} className="grid max-w-3xl gap-4">
    <p className="text-sm">Variáveis disponíveis · {variables.map(k=>"{"+k+"}").join(" ")}. Os links individuais são acrescentados na revisão.</p>
    {(Object.keys(models) as Template[]).map(k=><label key={k} className="grid gap-2 text-sm font-semibold">{templateNames[k]}
      <textarea name={k} defaultValue={models[k]} className="rounded-lg border bg-card p-3 font-normal" required rows={4} maxLength={1800}/>
    </label>)}
    <p role="status">{state.error ?? state.success}</p>
    <Button disabled={pending}>Salvar modelos</Button>
  </form>;
}
