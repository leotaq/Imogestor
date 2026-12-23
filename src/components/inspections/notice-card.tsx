"use client";

import { PropertyCode } from "@/components/property-code";
import { useActionState, useState } from "react";
import { ChevronRight, UserRound, Check, MessageCircle } from "lucide-react";
import { icons } from "./icons";
import Link from "next/link";
import { changeInspectionNotice } from "@/app/vistorias/actions";
import { Button } from "@/components/ui/button";

export function InspectionNoticeCard({role,type,typeLabel,created,code,address,demo,id,inspectionId,protocol,title,recipient,phone,message,canSend,own,read,sent,superseded,reservation}:{
  role:string;type:keyof typeof icons;typeLabel:string;created:string;code?:string;address:string;
  demo:boolean;id:string;inspectionId:string;protocol:string;title:string;recipient:string;phone:string|null;message:string;
  canSend:boolean;own:boolean;read:boolean;sent:boolean;superseded:boolean;reservation:"mine"|"other"|null;
}) {
  const [result,submit,pending]=useActionState(changeInspectionNotice,{});
  const [copy,setCopy]=useState("");
  const Icon=icons[type];
  const preparing=canSend && !sent && !superseded && !!reservation;
  const [status,color]=superseded?["Substituído","bg-secondary text-muted-foreground"]
    :sent?["Envio confirmado","bg-emerald-800 text-white"]
    :preparing?["Em preparo","bg-orange-100 text-orange-900"]
    :read?["Lido","bg-green-100 text-green-900"]
    :["Não lido","bg-blue-100 text-blue-900"];
  function control(intent:string,label:string) {
    return <form action={submit}>
      <input type="hidden" name="id" value={id}/><input type="hidden" name="intent" value={intent}/>
      <Button size="sm" variant={intent==="prepare"||intent==="sent"?"default":"outline"} disabled={pending}>
        {intent==="prepare" && <MessageCircle aria-hidden/>}{intent==="read" && <Check aria-hidden/>}{label}</Button>
    </form>;
  }
  return <li className="min-w-0 text-sm [overflow-wrap:anywhere]">
    <Link href={"/vistorias/"+inspectionId} className="group relative grid items-center gap-3 px-5 py-4 hover:bg-secondary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary @[480px]:grid-cols-2 @[820px]:grid-cols-[1.5fr_1fr_1fr_1rem] @[820px]:gap-4">
      <div className="flex items-start gap-3 pr-4 @[480px]:col-span-2 @[820px]:col-span-1 @[820px]:pr-0">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><Icon aria-hidden className="size-5"/></span>
        <div>
          <p className="font-semibold group-hover:text-primary">{title}</p>
          <p className="mt-0.5 text-xs font-medium text-primary">{protocol} · {typeLabel}</p>
          <p className="mt-1 text-xs text-muted-foreground"><PropertyCode code={code}/> {address}</p>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <UserRound aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground"/>
        <div><p className="font-medium">{recipient}</p><p className="mt-1 text-xs text-muted-foreground">{role}</p></div>
      </div>
      <div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}><span aria-hidden>{sent&&!superseded?"✓":"●"}</span>{status}</span>
        <p className="mt-1 text-xs tabular-nums text-muted-foreground">{created}</p>
      </div>
      <ChevronRight aria-hidden className="absolute right-4 top-5 size-4 text-muted-foreground group-hover:text-primary @[820px]:static"/>
    </Link>
    <div className="flex flex-wrap items-center gap-2 px-5 pb-4 empty:hidden @[820px]:pl-[4.5rem]">
      {own && !read && control("read","Marcar como lido")}
      {canSend && !sent && !superseded && !reservation && control("prepare","Preparar WhatsApp")}
      {preparing && reservation==="other" && <p className="text-sm text-muted-foreground">Outro integrante está preparando esta mensagem.</p>}
    </div>
    {canSend && reservation==="mine" && !sent && !superseded && <div className="mx-4 mb-4 grid min-w-0 gap-3 rounded-lg border bg-secondary/50 p-4">
      <textarea readOnly value={message} className="min-h-24 min-w-0 rounded-md border bg-card p-2 text-sm" aria-label="Mensagem preparada"/>
      <div className="flex flex-wrap gap-2">
        {demo ? <span>Simulação local · WhatsApp desativado</span> : !phone ? <span>Sem telefone válido. Confira o contato antes de copiar.</span> : <a href={"https://wa.me/"+phone.replace(/\D/g,"")+"?text="+encodeURIComponent(message)}
          target="_blank" rel="noreferrer" className="rounded-md border px-3 py-2 text-sm text-primary">Abrir WhatsApp</a>}
        <Button size="sm" variant="outline" type="button" onClick={async()=>{
          try {await navigator.clipboard.writeText(message);setCopy("Mensagem copiada.");}
          catch {setCopy("Selecione e copie o texto acima.");}
        }}>Copiar mensagem</Button>
        {control("sent","Confirmar envio manual")}{control("release","Liberar preparo")}
      </div>
      {copy && <p role="status" className="text-xs">{copy}</p>}
    </div>}
    {result.error && <p role="alert" className="px-5 pb-4 text-sm text-destructive">{result.error}</p>}
    {result.success && <p role="status" className="px-5 pb-4 text-sm text-primary">{result.success}</p>}
  </li>;
}
