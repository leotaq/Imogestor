"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { manageRepair } from "@/app/ordens/reparo";
import { phases, proofs } from "@/lib/repair-rules";
import { dateTime, saoPauloDateInput } from "@/lib/tickets";

type Repair={photoIds:string[];phase:string;revision:string;owner:string|null;phone:string|null;executor:string|null;access:string|null;
  proposed:Date|null;deadline:Date|null;requirements:string[];expires:Date|null};
export function RepairPanel({id,row,canManage,provider,now}:{now:number;id:string;row:Repair|null;canManage:boolean;provider?:string}){
  const [state,act,pending]=useActionState(manageRepair,{});
  const [copied,setCopied]=useState("");
  const phase=row?.phase ?? "released";
  const active=["active","reported"].includes(phase);
  const canLink=["invited","released","revise","active"].includes(phase);
  const overdue=row?.deadline && row.deadline.getTime()<now && phase!=="done" && phase!=="reported";
  return <section className="grid min-w-0 gap-3 rounded-xl border border-primary/25 bg-card p-5 text-sm shadow-xs">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold tracking-tight">Reparo pelo proprietário</h2>
      <span className="rounded-md bg-secondary px-2 py-1 font-medium text-primary">{phases[phase]}</span>
    </div>
    {row?.owner && <div className="grid gap-2 rounded-lg bg-secondary/60 p-4 break-words sm:grid-cols-2">
      <p><b>Proprietário</b><br/>{row.owner} · {row.phone}</p>
      <p><b>Execução</b><br/>{row.executor}</p>
      <p><b>Acesso</b><br/>{row.access}</p>
      <div>{phase==="review" && row.proposed && <p>Proposta · <b>{saoPauloDateInput(row.proposed).split("-").reverse().join("/")}</b></p>}
        {row.deadline && <p className={overdue?"font-semibold text-destructive":""}>{overdue?"Prazo vencido":"Prazo aceito"} · {dateTime.format(row.deadline)}</p>}</div>
    </div>}
    {phase==="review" && <p>Confirme a identidade do proprietário. O aceite pausa a contratação, preserva os orçamentos e invalida a aprovação anterior. {provider && "A indicação de "+provider+" será removida."}</p>}
    {row && row.photoIds.length>0 && <a href="#anexos" className="font-semibold text-primary underline">Ver fotos da conclusão ({row.photoIds.length})</a>}
    {phase==="active" && row?.requirements.includes("Fotos") && <p className="text-primary">Aguardando fotos. Envie o link de conclusão para o proprietário anexá-las.</p>}
    {phase==="reported" && <p>Confira o relato no histórico e valide o serviço antes de encerrar a ordem.</p>}
    {phase==="revise" && <p>Compartilhe um novo link para que o proprietário proponha outra data.</p>}
    {canManage && phase!=="done" ? <form action={act} className="grid min-w-0 gap-3">
      <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={row?.revision ?? "new"}/>
      {canLink && <div className="grid min-w-0 gap-2">
        <p className="text-muted-foreground">Envie o link pessoal apenas ao proprietário. Vale por sete dias e uma resposta. Gerar outro invalida o anterior.</p>
        <Button className="h-auto w-fit max-w-full whitespace-normal" disabled={pending} variant={active?"outline":"default"} name="intent" value="link" onClick={()=>setCopied("")}>
          {phase==="active"?"Gerar link de conclusão":phase==="revise"?"Gerar link de novo prazo":"Gerar link para o proprietário"}
        </Button>
        {state.link && <div className="flex min-w-0 flex-wrap gap-2">
          <Input className="min-w-0 flex-1" readOnly aria-label="Link pessoal" value={state.link} onFocus={e=>e.target.select()}/>
          <Button type="button" variant="outline" onClick={async()=>{
            try{await navigator.clipboard.writeText(state.link!);setCopied("Copiado");}
            catch{setCopied("Selecione o link para copiar");}
          }}>{copied||"Copiar link"}</Button>
          <a className="self-center text-primary underline" href={state.link} rel="noreferrer" target="_blank">Abrir formulário</a>
        </div>}
        {row?.expires && <span className="text-xs text-muted-foreground">Validade · {dateTime.format(row.expires)}</span>}
      </div>}
      {(phase==="review"||active) && <fieldset key={row?.revision} className="space-y-2 border-t pt-3">
        <legend className="font-semibold">Comprovações para validar a conclusão</legend>
        <p className="text-muted-foreground">Escolha o que será necessário. Pode deixar sem seleção.</p>
        <div className="flex flex-wrap gap-3">{proofs.map(c=><label key={c} className="flex items-center gap-1.5">
          <input type="checkbox" name="checks" value={c} defaultChecked={row?.requirements.includes(c)}/>{c}</label>)}</div>
        <Button className="h-auto max-w-full whitespace-normal" disabled={pending} name="intent" value={active?"requirements":"accept"} variant={active?"outline":"default"}>
          {active?"Atualizar exigências":"Aceitar prazo e confirmar reparo"}</Button>
      </fieldset>}
      {phase!=="released" && <details className="rounded-lg border p-3">
        <summary className="cursor-pointer font-medium">{active?"Validar conclusão ou rever condução":"Rever prazo ou retomar pela imobiliária"}</summary>
        <label className="mt-3 block">Motivo ou registro da verificação<textarea className="mt-1 w-full rounded-md border p-2" name="note" maxLength={800} rows={3}/></label>
        {active && !!row?.requirements.length && <div key={row.revision} className="my-2"><b>Confira o que já foi verificado</b>
          {row.requirements.map(c=><label key={c} className="block"><input name="verified" type="checkbox" value={c}/> {c}</label>)}</div>}
        <div className="mt-2 flex flex-wrap gap-2">
          {active && <Button disabled={pending} name="intent" value="finish">Validar e concluir ordem</Button>}
          {(active||phase==="review") && <Button disabled={pending} name="intent" value="revise" variant="outline">Pedir novo prazo</Button>}
          <Button disabled={pending} variant="outline" name="intent" value="release">Retomar pela imobiliária</Button>
        </div>
      </details>}
      {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
      {state.success && !state.link && <p role="status" className="text-primary">{state.success}</p>}
    </form> : phase!=="done" && <p>O gestor responsável pela ordem pode conduzir este reparo.</p>}
  </section>;
}
