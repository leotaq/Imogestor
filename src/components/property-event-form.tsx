"use client";
import { useActionState, useState } from "react";
import { registerEvent } from "@/app/imoveis/historico";
import { eventLabels } from "@/lib/property-events";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function PropertyEventForm({propertyId,today,parent,initialId,min}:{propertyId:string;today:string;parent?:string;initialId:string;min?:string}){
  const [id,setId]=useState(initialId);
  const [state,submit,pending]=useActionState(async (old:Parameters<typeof registerEvent>[0],data:FormData)=>{
    const result=await registerEvent(old,data);
    if(result.success) setId(crypto.randomUUID());
    return {...result,values:result.error?Object.fromEntries(data):undefined};
  },{values:undefined});
  const field=(k:string,def="")=>String(state.values?.[k]??def);
  return <details className="mt-3 text-sm">
    <summary className="w-fit cursor-pointer rounded-lg bg-primary px-3 py-2 font-medium text-primary-foreground">{parent?"Resolver divergência":"Novo registro"}</summary>
    <form key={id+JSON.stringify(state.values??{})} action={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="propertyId" value={propertyId}/><input type="hidden" name="id" value={id}/>
      <input type="hidden" name="resolvesId" value={parent??""}/>
      {parent ? <><input type="hidden" name="kind" value="solucao"/><input type="hidden" name="room" value=""/></> :
        <label className="grid min-w-0 gap-1">Tipo de registro<select className="h-10 min-w-0 rounded-md border bg-card px-2" name="kind" defaultValue={field("kind","entrada")}>
          {Object.entries(eventLabels).filter(([k])=>k!=="solucao").map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select></label>}
      <label className="grid min-w-0 gap-1">Data da ocorrência<Input type="date" required name="occurredOn" defaultValue={field("occurredOn",today)} min={min} max={today}/></label>
      {!parent && <label className="grid gap-1">Ambiente ou item<Input name="room" maxLength={80} placeholder="Cozinha, bancada" defaultValue={field("room")}/></label>}
      <label className="grid gap-1">Ordem vinculada (opcional)<Input name="protocol" list="ordens-imovel" placeholder="Protocolo da ordem" defaultValue={field("protocol")} maxLength={100}/></label>
      <label className="grid gap-1 sm:col-span-2">{parent?"Como foi resolvida?":"Condição observada"}
        <textarea className="rounded-md border bg-background p-3" rows={3} name="description" required minLength={5} maxLength={1200} defaultValue={field("description")}/>
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-2">Descreva apenas o imóvel. Evite nomes, contatos ou dados de contratos.</p>
      <Button disabled={pending} className="w-fit">{pending?"Salvando…":parent?"Registrar solução":"Salvar registro"}</Button>
      {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
      {state.success && <p role="status" className="text-primary">{state.success}</p>}
    </form>
  </details>;
}
