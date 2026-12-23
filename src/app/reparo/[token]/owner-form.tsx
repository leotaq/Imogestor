"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Photos } from "./photos";
import { proposeRepair } from "@/app/ordens/reparo";

export function OwnerForm({token,phase,today,requirements}:{token:string;phase:string;today:string;requirements:string[]}){
  const [files,setFiles]=useState<File[]>([]);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState("");
  const required=phase==="active" && requirements.includes("Fotos");
  const others=requirements.filter(r=>r!=="Fotos");
  const [state,send,pending]=useActionState(async (prev:Parameters<typeof proposeRepair>[0],form:FormData)=>{
    for(const file of files) form.append("files",file);
    return proposeRepair(prev,form);
  },{});
  const [self,setSelf]=useState(true);
  const report=phase==="active";
  return <form action={send} className="grid gap-4 text-sm">
    <input type="hidden" name="token" value={token}/><input type="hidden" name="phase" value={phase}/>
    <h1 className="text-2xl font-semibold tracking-tight">{report?"Informar conclusão":phase==="revise"?"Propor novo prazo":"Quero cuidar do reparo"}</h1>
    <p className="text-muted-foreground">{report?"A imobiliária vai validar o serviço antes de encerrar a ordem.":"O gestor patrimonial precisa confirmar a proposta. Aguarde o aceite antes de iniciar ou alterar o prazo."}</p>
    {phase==="invited" && <>
      <label>Seu nome<Input name="owner" required maxLength={120} minLength={2}/></label>
      <label>Seu WhatsApp com DDD<Input type="tel" name="phone" required maxLength={40}/></label>
      <label>Quem fará o reparo?
        <select className="mt-1 block h-10 w-full rounded-lg border bg-card px-2" value={self?"self":"other"} onChange={e=>setSelf(e.target.value==="self")}>
          <option value="self">Eu mesmo</option><option value="other">Profissional de minha confiança</option>
        </select>
      </label>
      {self?<input type="hidden" name="executor" value="Próprio proprietário"/>:
        <label>Nome e contato do profissional<Input name="executor" minLength={2} maxLength={120} required/></label>}
      <label>Como será o acesso ao imóvel?<Input name="access" placeholder="Ex. Combinar com o inquilino" minLength={2} maxLength={400} required/></label>
    </>}
    {report ? <>
      {!!others.length && <p>Combine com a imobiliária como apresentar as comprovações solicitadas · {others.join(", ")}</p>}
      <label>O que foi feito?<textarea className="mt-1 w-full rounded-lg border p-3" rows={4} name="note" value={note} onChange={e=>setNote(e.target.value)} disabled={pending} maxLength={800} required/></label>
      <Photos required={required} files={files} onChange={setFiles} busy={busy} setBusy={setBusy} disabled={pending}/>
    </> : <label>Data proposta para conclusão<Input name="date" type="date" min={today} required/></label>}
    {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
    <Button disabled={pending||busy||(required&&!files.length)}>{pending?"Enviando…":report?"Informar conclusão":"Enviar proposta ao gestor"}</Button>
  </form>;
}
