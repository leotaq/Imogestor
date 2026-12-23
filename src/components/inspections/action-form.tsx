"use client";

import { useActionState } from "react";
import { updateInspection } from "@/app/vistorias/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Intent="assign"|"schedule"|"performed"|"reschedule"|"close"|"cancel";
const labels:Record<Intent,string>={assign:"Atribuir vistoriador",schedule:"Agendar visita",performed:"Informar realização no SAMI",reschedule:"Solicitar reagendamento",close:"Encerrar solicitação",cancel:"Cancelar vistoria"};
export function InspectionAction({id,revision,intent,inspectors=[],assigned=false,scheduled=false,day="",from="",to="",today}:{
  id:string;revision:number;intent:Intent;inspectors?:{id:string;name:string}[];assigned?:boolean;scheduled?:boolean;
  day?:string;from?:string;to?:string;today:string;
}) {
  const [result,submit,pending]=useActionState(updateInspection,{});
  const reason=intent==="reschedule"||intent==="cancel"||intent==="assign"&&assigned||intent==="schedule"&&scheduled;
  const label=intent==="schedule"&&scheduled?"Reagendar visita":labels[intent];
  return <form key={revision} action={submit} className="grid min-w-0 gap-3 text-sm [&_label]:min-w-0 [&_input]:min-w-0 [&_textarea]:min-w-0">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
    <input type="hidden" name="intent" value={intent}/>
    {intent==="assign" && <label className="grid gap-1">Vistoriador<select name="inspectorId" required defaultValue="" className="h-10 min-w-0 rounded-md border bg-card px-2">
      <option value="" disabled>Selecione</option>{inspectors.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
    {intent==="schedule" && <>
      <p className="text-muted-foreground">Horário de Brasília.</p>
      <div className="grid grid-cols-2 gap-3 [&>label:first-child]:col-span-2">
        <label className="grid gap-1">Data<Input type="date" name="day" min={today} defaultValue={day} required/></label>
        <label className="grid gap-1">Início<Input type="time" name="from" defaultValue={from} required/></label>
        <label className="grid gap-1">Término<Input type="time" name="to" defaultValue={to} required/></label>
      </div>
    </>}
    {reason && <label className="grid gap-1">Motivo<textarea name="reason" required minLength={3} maxLength={1000}
      className="rounded-md border bg-background p-2" rows={2}/></label>}
    <Button disabled={pending || intent==="assign" && !inspectors.length} variant={intent==="cancel"?"outline":"default"} className="h-auto min-h-10 w-full whitespace-normal">
      {pending?"Salvando…":label}</Button>
    {result.error && <p role="alert" className="text-destructive">{result.error}</p>}
    {result.success && <p role="status" className="text-primary">{result.success}</p>}
  </form>;
}
