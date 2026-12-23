"use client";
import { useActionState } from "react";
import { linkRepeat } from "@/app/indicadores/actions";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function RepeatForm({id,revision,previous}:{id:string;revision:string;previous?:string}){
  const [state,submit,pending]=useActionState(linkRepeat,{});
  return <details className="rounded-xl border bg-card p-4 text-sm">
    <summary className="cursor-pointer font-semibold">{previous?"Reincidência · "+previous:"Vincular problema recorrente"}</summary>
    <form action={submit} className="mt-3 grid gap-3">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
      <input type="hidden" name="intent" value={previous?"remove":"link"}/>
      <p className="text-muted-foreground">Use apenas se o mesmo problema voltou após um reparo. O vínculo alimenta os indicadores e não altera o serviço.</p>
      {!previous && <label>Protocolo anterior<Input name="protocol" maxLength={100} required placeholder="OS-…"/></label>}
      <Button variant="outline" disabled={pending}>{previous?"Remover vínculo":"Confirmar reincidência"}</Button>
      {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
      {state.success && <p role="status">{state.success}</p>}
    </form>
  </details>;
}
