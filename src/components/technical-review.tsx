"use client";

import { useActionState } from "react";
import { technicalReview } from "@/app/ordens/revisao";
import type { ReviewPhase } from "@/lib/review-rules";
import { Button } from "./ui/button";

const labels={open:"Contestar conclusão",return:"Solicitar retorno ao prestador",reported:"Informar retorno realizado",
  resolved:"Confirmar solução",declined:"Considerar improcedente"};
export function ReviewForm({id,revision,options}:{id:string;revision:string;options:ReviewPhase[]}){
  const [state,submit,pending]=useActionState(technicalReview,{});
  if(!options.length) return null;
  return <details className="mt-3">
    <summary className="w-fit cursor-pointer font-semibold text-primary">{options.length===1?labels[options[0]]:"Analisar contestação"}</summary>
    <form action={submit} className="mt-3 grid max-w-2xl gap-3">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
      {options.length===1?<input type="hidden" name="phase" value={options[0]}/>:
        <label className="grid gap-1">Decisão<select className="min-w-0 rounded-md border bg-card p-2" name="phase" defaultValue="" required>
          <option value="">Escolha a ação</option>{options.map(k=><option key={k} value={k}>{labels[k]}</option>)}
        </select></label>}
      <label className="grid gap-1">{options[0]==="open"?"O que ficou pendente?":"Parecer técnico"}
        <textarea className="rounded-md border bg-background p-2" name="note" required minLength={10} maxLength={1500} rows={3}/></label>
      <p className="text-xs text-muted-foreground">Use apenas informações do serviço. A orientação de retorno ficará visível ao prestador e a decisão final ao solicitante.</p>
      <Button disabled={pending} className="w-fit">{pending?"Salvando…":"Registrar revisão"}</Button>
      {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
    </form>
  </details>;
}
