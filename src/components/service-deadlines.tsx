"use client";
import { useActionState, useState } from "react";
import { adjustDeadline,saveDefaults,reschedule } from "@/app/ordens/prazos";
import { dateTime, urgencies, type slaHours } from "@/lib/tickets";
import { Input } from "./ui/input";
import { Button } from "./ui/button";

function Result({error,success}:{error?:string;success?:string}){
  return error ? <p role="alert" className="text-sm text-destructive">{error}</p> :
    success ? <p role="status" className="text-sm text-primary">{success}</p> : null;
}
export function Defaults({hours}:{hours:typeof slaHours}){
  const [result,submit,pending]=useActionState(saveDefaults,{});
  return <form action={submit} className="max-w-xl space-y-5 rounded-xl border bg-card p-5">
    <p className="text-sm text-muted-foreground">Horas corridas desde a abertura. Os valores valem para novas ordens e mudanças de urgência. Os prazos já registrados ficam preservados.</p>
    <div className="grid gap-4 sm:grid-cols-2">{(Object.keys(hours) as (keyof typeof hours)[]).map(k=>
      <label key={k} className="grid gap-1 text-sm font-medium">{urgencies[k]} (horas)<Input type="number" required min={1} max={8760} name={k} defaultValue={hours[k]}/></label>)}</div>
    <Button disabled={pending}>Salvar prazos</Button><Result {...result}/>
  </form>;
}
export function Deadline({id,version,opened,initial}:{id:string;version:string;opened:number;initial:number}){
  const [result,submit,pending]=useActionState(adjustDeadline,{});
  const [hours,setHours]=useState(String(initial));
  const value=Number(hours);
  return <details className="mt-3 rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-medium">Ajustar prazo de atendimento</summary>
    <form action={submit} className="mt-3 grid gap-3">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/>
      <label>Horas corridas desde a abertura<Input required type="number" min={1} max={8760} name="hours" value={hours} onChange={e=>setHours(e.target.value)}/></label>
      {Number.isInteger(value) && value>0 && value<=8760 && <p>Novo vencimento · {dateTime.format(opened+value*3600000)}</p>}
      <p className="text-muted-foreground">A visita e o prazo acordado com o proprietário continuam iguais. Alterar a urgência recalcula o prazo de atendimento.</p>
      <label>Justificativa do ajuste<Input required minLength={10} maxLength={500} name="reason"/></label>
      <Button disabled={pending}>Salvar ajuste</Button><Result {...result}/>
    </form>
  </details>;
}

export function VisitForm({id,version,today}:{id:string;version:string;today:string}){
  const [result,submit,pending]=useActionState(reschedule,{});
  return <details className="mb-5 rounded-xl border bg-card p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Reagendar visita</summary>
    <form action={submit} className="mt-3 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/>
      <p className="sm:col-span-2">Informe as datas combinadas. Se o horário ainda não estiver definido, deixe ambos os horários em branco. Use o horário de Brasília.</p>
      <label>Data inicial<Input name="start" type="date" min={today} required/></label>
      <label>Data final<Input name="end" type="date" min={today} required/></label>
      <label>Hora de início<Input name="from" type="time"/></label>
      <label>Hora de término<Input name="to" type="time"/></label>
      <label className="sm:col-span-2">Motivo do reagendamento<Input name="reason" minLength={10} maxLength={500} required/></label>
      <Button disabled={pending}>Salvar nova visita</Button><Result {...result}/>
    </form>
  </details>;
}
