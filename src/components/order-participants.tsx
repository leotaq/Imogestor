"use client";
import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { updateParticipants } from "@/app/ordens/interna";
import { whatsappPhoneSchema } from "@/lib/credentials";
import { keyHolder, participantKinds, type Participant } from "@/lib/participants";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function Participants({initial=[]}:{initial?:Participant[]}){
  const [rows,setRows]=useState(initial);
  function updateRow(id:string, changes:Partial<Participant>) {
    setRows(old=>old.map(row=>row.id===id?{...row,...changes}:row));
  }
  const numbers=rows.map(p=>whatsappPhoneSchema.safeParse(p.phone).data).filter(Boolean);
  const shared=new Set(numbers).size<numbers.length;
  return <fieldset className="grid min-w-0 gap-3 text-sm">
    <legend className="mb-1 font-semibold">Participantes do WhatsApp</legend>
    <p className="text-muted-foreground">Escolha quem receberá as atualizações. Você pode incluir contatos depois. O envio é manual.</p>
    <p className="rounded-md bg-muted p-3 text-muted-foreground">Imóvel vazio? Adicione o responsável pelas chaves para combinar o acesso apenas nas visitas agendadas. Inclua o proprietário separadamente e retire antigos moradores da lista.</p>
    {rows.map((p,i)=><div key={p.id} className="grid min-w-0 gap-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <select name="label" aria-label={"Vínculo "+(i+1)} className="h-10 min-w-0 flex-1 rounded-md border bg-card px-2" value={p.label} onChange={e=>updateRow(p.id,{label:e.target.value as Participant["label"]})}>
          {participantKinds.map(k=><option key={k}>{k}</option>)}
        </select>
        <Button type="button" variant="ghost" aria-label={"Remover participante "+(i+1)} onClick={()=>setRows(old=>old.filter(x=>x.id!==p.id))}><Trash2/></Button>
      </div>
      <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        <label>Nome<Input name="name" minLength={2} maxLength={120} required value={p.name} onChange={e=>updateRow(p.id,{name:e.target.value})}/></label>
        <label>WhatsApp com DDD<Input name="phone" type="tel" maxLength={40} required value={p.phone} onChange={e=>updateRow(p.id,{phone:e.target.value})}/></label>
      </div>
    </div>)}
    {shared && <label key={JSON.stringify(rows)} className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-amber-900">
      <input type="checkbox" name="sharedPhone" required className="mt-1"/>
      Confirmo que pessoas diferentes compartilham este WhatsApp. Vou conferir o destinatário de cada mensagem.
    </label>}
    <Button className="w-fit" type="button" variant="outline" disabled={rows.length>=25} onClick={()=>setRows(old=>[...old,{id:crypto.randomUUID(),name:"",phone:"",label:keyHolder}])}><Plus/>Adicionar responsável pelas chaves</Button>
    <Button className="w-fit" type="button" variant="outline" disabled={rows.length>=25} onClick={()=>setRows(old=>[...old,{id:crypto.randomUUID(),name:"",phone:"",label:"Gestor de locações"}])}><Plus/>Adicionar participante</Button>
  </fieldset>;
}

export function EditParticipants({id,revision,participants}:{id:string;revision:string;participants:Participant[]}){
  const [state,submit,pending]=useActionState(updateParticipants,{});
  return <details className="rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-medium">Participantes do WhatsApp ({participants.length})</summary>
    <form action={submit} className="mt-4 grid min-w-0 gap-3">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
      <Participants key={revision} initial={participants}/>
      <Button className="w-fit" disabled={pending}>Salvar participantes</Button>
      {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
      {state.success && <p role="status" className="text-primary">{state.success}</p>}
    </form>
  </details>;
}
