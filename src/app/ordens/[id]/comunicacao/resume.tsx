"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Recipient } from "@/lib/messages";
import { resumeMessages } from "../../whatsapp";

export function ResumeMessages({id,version,contacts}:{id:string;version:string;contacts:Recipient[]}){
  const [result,submit,pending]=useActionState(resumeMessages,{});
  return <form action={submit} className="space-y-4 rounded-xl border bg-card p-5 text-sm">
    <h2 className="text-lg font-semibold">Ordem restaurada · comunicação suspensa</h2>
    <p>Confira os destinatários e os convites na ordem. Os links antigos dos convites foram substituídos. Se a aprovação estiver pendente, gere um novo link.</p>
    <ul className="divide-y">{contacts.map((c,i)=><li className="py-2" key={i}>{c.label} · {c.name || "Sem nome"} · {c.phone || "Sem telefone"}</li>)}</ul>
    <Link className="block text-primary underline" href={"/ordens/"+id}>Revisar ordem e convites</Link>
    <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/>
    <label className="flex items-center gap-2"><input type="checkbox" name="checked" required/>Conferi os destinatários e os links da ordem.</label>
    <Button disabled={pending}>Retomar comunicação</Button>
    {result.error && <p role="alert">{result.error}</p>}
  </form>;
}
