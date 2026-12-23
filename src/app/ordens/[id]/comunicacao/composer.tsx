"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, MessageCircle, Plus, Send } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateTime } from "@/lib/tickets";
import type { communication } from "@/lib/communication";
import { sharedContacts } from "@/lib/participants";
import { decisionReasons, canCopyDraft, desktopLink, renderText, templateNames, type Template, type Task } from "@/lib/messages";
import { messageAction, type Preparation } from "../../whatsapp";

type Data=NonNullable<Awaited<ReturnType<typeof communication>>>;
const label="grid min-w-0 gap-1.5 text-sm font-medium";
const select="h-10 w-full min-w-0 rounded-md border bg-card px-2 text-sm";
const manual:Task={key:"manual",title:"Nova mensagem",template:"custom",recipient:{name:"",phone:"",label:"Outro contato"}};

export function Composer({data,id,initial,admin}:{data:Data;id:string;initial?:string;admin:boolean}) {
  const [selected,setSelected]=useState(initial ?? data.tasks.find(t=>!t.busy && !(t.until && t.until>data.now))?.key ?? "manual");
  const [feedback,setFeedback]=useState("");
  const [locked,setLocked]=useState(false);
  const [finished,setFinished]=useState<string[]>([]);
  const tasks=data.tasks.filter(t=>!finished.includes(t.key));
  const task:Task=selected==="warranty" && data.warranty ? {...manual,title:"Consultar garantia · "+data.warranty.protocol,recipient:data.warranty}
    : tasks.find(t=>t.key===selected) ?? manual;
  const invites=tasks.filter(t=>t.template==="invite" && !t.busy && !(t.until && t.until>data.now));
  const router=useRouter();
  function choose(key:string) { setSelected(key); setFeedback(""); }
  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
    <section className="grid min-w-0 gap-2 rounded-xl border bg-card p-4">
      <h2 className="mb-1 font-semibold">Pendências · {tasks.length}</h2>
      {!task.busy && tasks.some(t=>t.busy) && <Button variant="outline" disabled={locked} onClick={()=>router.refresh()}>Atualizar disponibilidade</Button>}
      {tasks.map(t=><button key={t.key} disabled={locked || t.busy} aria-pressed={task.key===t.key} onClick={()=>choose(t.key)}
        className="cursor-pointer rounded-lg border p-3 text-left text-sm hover:bg-secondary disabled:opacity-60 aria-pressed:border-primary aria-pressed:bg-secondary">
        <span className="block break-words font-medium">{t.title}</span>
        <span className="text-xs text-muted-foreground">{t.preparation ? t.preparation : t.until && t.until>data.now ? "Adiada até "+dateTime.format(new Date(t.until)) : t.recipient.name || "Informar contato"}</span>
      </button>)}
      {invites.length>0 && <Button variant="outline" disabled={locked} onClick={()=>choose(invites[0].key)}><Send/>Fila de convites · {invites.length}</Button>}
      <Button disabled={locked} variant="outline" onClick={()=>choose("manual")}><Plus/>Nova mensagem</Button>
      {admin && <Link href="/notificacoes/modelos" className="pt-2 text-center text-sm font-medium text-primary underline">Editar modelos da equipe</Link>}
    </section>
    <div className="min-w-0">
      {feedback && <p role="status" className="mb-3 rounded-lg bg-secondary p-3 text-sm text-primary">{feedback}</p>}
      {task.busy ? <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">{task.title}</h2>
        <p className="text-sm">{task.preparation}</p>
        <p className="text-sm text-muted-foreground">Aguarde a liberação para evitar um envio duplicado.</p>
        <Button variant="outline" onClick={()=>router.refresh()}>Atualizar disponibilidade</Button>
      </section> :
        <Editor key={selected+":"+finished.length} task={task} data={data} id={id} admin={admin}
          lock={setLocked} finish={(msg)=>{
            setFeedback(msg);
            setLocked(false);
            if(task.key!=="manual") setFinished(old=>[...old,task.key]);
            const next=task.template==="invite" ? invites.find(t=>t.key!==task.key) : null;
            setSelected(next?.key ?? "manual");
            router.refresh();
          }} />}
    </div>
  </div>;
}

function Editor({task,data,id,admin,lock,finish}:{task:Task;data:Data;id:string;admin:boolean;lock:(v:boolean)=>void;finish:(msg:string)=>void}) {
  const [model,setModel]=useState(task.template);
  const [recipient,setRecipient]=useState(task.recipient);
  const warranty=data.warranty && task.recipient.label===data.warranty.label ? data.warranty : null;
  const [draft,setDraft]=useState<string|undefined>(warranty ?
    "Olá, "+warranty.name+"! Recebemos a ordem "+data.fields.protocolo+" e identificamos um serviço anterior de "+data.fields.categoria+" na ordem "+warranty.protocol+". Pode verificar se há cobertura pela garantia e nos dar um retorno?" : task.preset);
  const [link,setLink]=useState("");
  const [ready,setReady]=useState<Preparation>();
  const [opened,setOpened]=useState(false);
  const [pending,start]=useTransition();
  const [error,setError]=useState("");
  const [hint,setHint]=useState("");
  const [decision,setDecision]=useState<"later"|"dismiss"|null>(null);
  const [reason,setReason]=useState("");
  function askReason(next:"later"|"dismiss"){
    setDecision(next);setReason("");setError("");setHint("");
  }
  const [verified,setVerified]=useState(false);
  const shared=sharedContacts(data.recipients,recipient.phone);
  const blocked=shared.length>0 && (!verified || !shared.some(p=>p.name===recipient.name.trim()));
  const free=task.key==="manual";
  const text=draft ?? renderText(data.models[model],{...data.fields,nome:recipient.name.trim() || "tudo bem"});
  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(text);
      setHint("Rascunho copiado. Confira o destinatário antes de colar. Nenhum envio registrado.");
    } catch {
      setHint("Selecione o texto da mensagem e copie manualmente. Nenhum envio registrado.");
    }
  }
  function act(op:"failed"|"prepare"|"release"|"sent"|"later"|"dismiss") {
    setError(""); setHint(""); lock(true);
    start(async()=>{
      try {
        const result=await messageAction({reason,revision:task.preset || warranty ? "automatico" : data.revisions[model],verified,op,id,version:data.version,key:task.key,recipient:recipient.name,phone:recipient.phone,text,model,link,attempt:ready?.attempt});
        if(result.error){ setError(result.error); lock(!!ready); return; }
        if(op==="prepare") setReady(result);
        else if(op==="release" || op==="failed"){
          setVerified(false);setReady(undefined);setOpened(false);lock(false);
          if(op==="failed") setHint(free ? "Falha registrada. Revise o contato para tentar novamente." : "Falha registrada. A pendência continua aberta. Confira o número ou copie o rascunho.");
        }
        else finish(result.success ?? "Registrado.");
      }catch{setError("Não foi possível confirmar. Confira o histórico antes de tentar novamente.");lock(!!ready);}
    });
  }
  const href=ready?.phone && ready.text ? desktopLink(ready.phone,ready.text) : null;
  return <section className="space-y-4 rounded-xl border bg-card p-4 shadow-xs sm:p-6">
    <div className="flex items-center gap-2 font-semibold"><MessageCircle className="size-5 text-primary"/>{task.title}</div>
    {decision ? <div className="space-y-3 rounded-lg bg-secondary p-4">
      <p className="text-sm font-medium">{decision==="later"?"O aviso sairá da central por 24 horas.":"A dispensa encerra este aviso para a equipe."}</p>
      <label className={label}>Motivo da decisão<select className={select} value={reason} onChange={e=>setReason(e.target.value)}>
        <option value="">Selecione um motivo</option>
        {decisionReasons[decision].map(r=><option key={r}>{r}</option>)}
      </select></label>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!reason || pending} onClick={()=>act(decision)}>{decision==="later"?"Confirmar adiamento":"Confirmar dispensa"}</Button>
        <Button disabled={pending} variant="outline" onClick={()=>{setDecision(null);setReason("");setError("");}}>Cancelar</Button>
      </div>
    </div> : !ready ? <>
      <fieldset onChange={()=>{setHint("");setError("");}} disabled={pending} className="grid min-w-0 gap-4">
        {free && !warranty && <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Participante<select className={select} defaultValue="" onChange={e=>{setVerified(false);setRecipient(data.recipients[Number(e.target.value)] ?? manual.recipient);setDraft(undefined);}}>
            <option value="-1">Outro contato</option>{data.recipients.map((r,i)=><option key={i} value={i}>{r.label}{r.name && " · "+r.name}</option>)}
          </select></label>
          <label className={label}>Modelo<select className={select} value={model} onChange={e=>{setModel(e.target.value as Template);setDraft(undefined);}}>
            {(Object.keys(templateNames) as Template[]).filter(k=>k!=="invite" && k!=="approval").map(k=><option key={k} value={k}>{templateNames[k]}</option>)}
          </select></label>
        </div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Nome · {recipient.label}<Input maxLength={120} value={recipient.name} readOnly={!!task.preset && !!task.recipient.phone && !free} onChange={e=>{setVerified(false);setRecipient({...recipient,name:e.target.value});}}/></label>
          <label className={label}>WhatsApp com DDD<Input type="tel" maxLength={40} placeholder="(51) 99999-9999" value={recipient.phone}
            readOnly={!!task.preset && !!task.recipient.phone || model==="invite" && !!task.recipient.phone} onChange={e=>{setVerified(false);setRecipient({...recipient,phone:e.target.value});}}/></label>
        </div>
        {shared.length>0 && <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <strong>WhatsApp compartilhado</strong>
          <p>{shared.map(p=>p.name).join(" · ")}</p>
          <p>Confira quem tem acesso à conversa antes de compartilhar dados ou links individuais.</p>
          {shared.some(p=>p.name===recipient.name.trim()) ?
            <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/>Confirmei que a mensagem é para {recipient.name}</label>
            : <p>Informe o nome de um dos contatos acima.</p>}
        </div>}
        {!task.recipient.phone && !free && <p className="text-sm text-amber-800">Confira o número com o destinatário. O preenchimento vale apenas para este envio.</p>}
        {model==="approval" && <label className={label}>Link de aprovação vigente<Input type="url" value={link} onChange={e=>setLink(e.target.value)} placeholder="Cole o link gerado em Orçamentos"/></label>}
        <label className={label}>Mensagem<textarea className="w-full rounded-lg border p-3 text-base font-normal" rows={6} maxLength={3000} value={text} onChange={e=>setDraft(e.target.value)}/></label>
        <p className="text-xs text-muted-foreground">A edição vale só para esta mensagem. {["invite","approval"].includes(model) && "O link individual será incluído na revisão."}</p>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || blocked} onClick={()=>act("prepare")}>Revisar mensagem</Button>
        {canCopyDraft(model,text) && <Button variant="outline" disabled={pending || blocked} onClick={copyDraft}><Copy/>Copiar rascunho</Button>}
        {!free && <Button variant="outline" disabled={pending} onClick={()=>askReason("later")}>Adiar 24 h</Button>}
        {!free && admin && <Button variant="ghost" disabled={pending} onClick={()=>askReason("dismiss")}>Dispensar</Button>}
      </div>
      {hint && <p role="status" className="text-sm">{hint}</p>}
    </> : <>
      <p className="break-words text-sm font-semibold">{recipient.name} · {ready.phone}</p>
      <p className="rounded-xl bg-secondary p-4 text-sm break-words whitespace-pre-wrap select-text">{ready.text}</p>
      <p className="text-sm text-muted-foreground">Confira o destinatário e o texto. A reserva desta pendência dura 10 minutos. O envio é feito por você no aplicativo.</p>
      <div className="flex flex-wrap gap-2">
        {ready.demo ? <Button onClick={()=>{setOpened(true);setHint("Simulação concluída. Nenhum aplicativo externo foi aberto.");}}><MessageCircle/>Simular abertura</Button> :
          href && <a className={buttonVariants()} href={href} onClick={()=>setOpened(true)}><MessageCircle/>Abrir WhatsApp</a>}
        <Button variant="outline" onClick={async()=>{
          try {await navigator.clipboard.writeText(ready.text!);setOpened(true);setHint("Mensagem copiada. Confira a conversa antes de colar.");}
          catch{setHint("Selecione o texto acima e copie manualmente.");}
        }}><Copy/>Copiar mensagem</Button>
        <Button variant="outline" disabled={pending} onClick={()=>act("failed")}>WhatsApp não abriu</Button>
        <Button variant="ghost" disabled={pending} onClick={()=>act("release")}>Voltar à edição</Button>
      </div>
      {hint && <p role="status" className="text-sm">{hint}</p>}
      <div className="space-y-3 border-t pt-4">
        <p className="text-sm font-medium">{ready.demo ? "Deseja registrar o envio fictício?" : "Você enviou a mensagem pelo WhatsApp?"}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending || !opened} variant={opened ? "default" : "outline"} onClick={()=>act("sent")}><Check/>{ready.demo ? "Confirmar simulação" : "Sim, enviei"}</Button>
          {!free && <Button disabled={pending} variant="outline" onClick={()=>askReason("later")}>Enviar depois</Button>}
        </div>
      </div>
    </>}
    {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
  </section>;
}
