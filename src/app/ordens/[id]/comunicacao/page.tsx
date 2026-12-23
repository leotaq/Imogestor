import { isExecutive } from "@/lib/roles";
import { ResumeMessages } from "./resume";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OperationShell } from "@/components/operation-shell";
import { assignmentRoles } from "@/lib/roles";
import { requireUser } from "@/lib/access";
import { communication } from "@/lib/communication";
import { Composer } from "./composer";

export const metadata={title:"Comunicação da ordem"};
export default async function Communication({params,searchParams}:{
  params:Promise<{id:string}>;searchParams:Promise<{item?:string;convite?:string;garantiaAtiva?:string;garantia?:string}>;
}) {
  const user=await requireUser(assignmentRoles);
  const {id}=await params;
  const {item,convite,garantia,garantiaAtiva}=await searchParams;
  const data=await communication(user,id,garantia);
  if (!data) notFound();

  const selected=data.tasks.find(t=>garantiaAtiva ? t.claim : t.key===item || (convite && t.invite===convite));
  return <OperationShell user={user} section="detalhe">
    <div className="mx-auto max-w-6xl">
      <nav className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-primary">
        <Link className="flex items-center gap-1" href={"/ordens/"+id}><ArrowLeft className="size-4"/>{data.fields.protocolo}</Link>
        <Link href="/notificacoes?aba=whatsapp">Todas as pendências</Link>
      </nav>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Comunicação da ordem</h1>
      <p className="mt-1 mb-5 text-sm text-muted-foreground">{data.fields.imovel} · {data.fields.categoria}</p>
      {process.env.WHATSAPP_DEMO==="1" && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Demonstração · a abertura do WhatsApp é simulada. Nenhuma mensagem real será enviada.</p>}
      {(item || convite || garantiaAtiva) && !selected && <p role="alert" className="mb-4 text-sm text-destructive">A pendência selecionada não está mais disponível. Confira o histórico.</p>}
      {garantia && !data.warranty && <p role="alert">Garantia indisponível. Confira a ordem antes de prosseguir.</p>}
      {data.cancelled ? <p>Comunicação suspensa porque a ordem foi cancelada.</p> :
        data.hold ? <ResumeMessages id={id} version={data.version} contacts={data.recipients}/> :
        <Composer key={garantia} id={id} data={data} initial={garantia && data.warranty ? "warranty" : selected?.key ?? (item || convite || garantia || garantiaAtiva ? "manual" : undefined)} admin={isExecutive(user.role)} />}
      <section className="mt-6 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Histórico de comunicação</h2>
        {!data.history.length && <p className="mt-2 text-sm text-muted-foreground">Nenhum envio registrado nesta ordem.</p>}
        <ol className="divide-y">{data.history.map(h=><li key={h.id} className="py-3 text-sm">
          <p className="font-medium">{h.action}</p><p className="break-words">{h.details}</p>
          <p className="mt-1 text-xs text-muted-foreground">{h.date} · {h.actor}</p></li>)}</ol>
      </section>
    </div>
  </OperationShell>;
}
