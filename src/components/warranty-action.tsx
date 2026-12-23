"use client";

import { useActionState } from "react";
import { warrantyAction } from "@/app/ordens/garantia";
import { Button } from "./ui/button";

type Props={id:string;version:string} & (
  {intent:"activate";item:string;provider:string;protocol:string} |
  {intent:"schedule";today:string;date?:string} |
  {intent:"finish"}
);

export function WarrantyAction(props:Props) {
  const [state,submit,pending]=useActionState(warrantyAction,{});
  const form=<form action={submit} className="mt-3 grid gap-3 text-sm">
    <input type="hidden" name="id" value={props.id}/>
    <input type="hidden" name="intent" value={props.intent}/>
    <input type="hidden" name="version" value={props.version}/>
    {props.intent==="activate" && <>
      <input type="hidden" name="key" value={props.item}/>
      <p>A ordem seguirá direto para agendamento com {props.provider}. Convites e propostas pendentes serão encerrados. O envio pelo WhatsApp continua manual.</p>
      <label className="flex items-start gap-2 font-medium">
        <input name="confirmed" type="checkbox" required className="mt-1 size-4 shrink-0 accent-primary"/>
        {props.provider} confirmou que a garantia da {props.protocol} cobre este reparo sem custo adicional.
      </label>
    </>}
    {props.intent==="schedule" && <label className="grid w-fit gap-1 font-medium">Data combinada com o prestador
      <input type="date" className="rounded-md border bg-card p-2" name="date" required min={props.today} defaultValue={props.date}/>
    </label>}
    {props.intent==="finish" && <label className="flex items-start gap-2"><input name="validated" type="checkbox" required className="mt-1 size-4 accent-primary"/>Conferi as fotos e confirmo a conclusão do reparo em garantia.</label>}
    <Button className="w-fit max-w-full" disabled={pending}>{pending?"Salvando…":props.intent==="activate"?"Confirmar encaminhamento":props.intent==="schedule"?"Salvar agendamento":"Validar e finalizar em garantia"}</Button>
    {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
    {state.success && <p role="status" className="text-primary">{state.success}</p>}
  </form>;
  if (props.intent!=="activate") return form;
  return <details className="mt-3 rounded-lg border border-primary/30 bg-card p-3">
    <summary className="cursor-pointer font-semibold text-primary">Acionar garantia</summary>
    {form}
  </details>;
}
