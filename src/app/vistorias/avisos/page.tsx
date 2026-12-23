import { propertyCodeLabel } from "@/lib/property-code";
import { Bell, History, Inbox, MessageCircle } from "lucide-react";
import { inspectionTypes } from "@/lib/inspections";
import { dateTime } from "@/lib/tickets";
import Link from "next/link";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { InspectionNav } from "@/components/inspections/navigation";
import { InspectionNoticeCard } from "@/components/inspections/notice-card";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { assignmentRoles, inspectionRoles, inspectionManagers, roleLabels } from "@/lib/roles";
import { accountIdentity, getAccountNames, getNovabaseProperties } from "@/lib/novabase-catalog";
import { inspectionScope } from "@/lib/inspection-queries";
import { whatsappPhoneSchema } from "@/lib/credentials";

export default async function InspectionNotices({searchParams}:{searchParams:Promise<{historico?:string}>}) {
  const user=await requireUser(inspectionRoles), db=getDatabase();
  const all=inspectionManagers.includes(user.role), canSend=assignmentRoles.includes(user.role);
  const history=(await searchParams).historico==="1";
  const rows=await db.inspectionNotice.findMany({where:{
    event:{inspection:inspectionScope(user)}, ...(all?{}:{recipientId:user.id,recipientRole:user.role}),...(history?{}:{supersededAt:null}),
  },orderBy:{createdAt:"desc"},take:100,include:{
    recipient:{select:{...accountIdentity,phone:true}},event:{select:{action:true,inspection:{select:{id:true,protocol:true,type:true,propertyId:true}}}},
  }});
  const [nameOf,properties]=await Promise.all([
    getAccountNames(rows.map(r=>r.recipient)),
    getNovabaseProperties([...new Set(rows.map(r=>r.event.inspection.propertyId))]),
  ]);
  const byId=new Map(properties.map(p=>[p.id,p]));
  const tab="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium";
  const settings=await db.noticeSettings.findMany({where:{scope:{in:rows.map(r=>"inspection-notice:"+r.id)}}});
  const now=new Date().getTime();
  const reservations=new Map(settings.map(s=>[s.scope,z.object({actor:z.string(),expires:z.number()}).safeParse(s.config)]));
  return <OperationShell user={user} section="vistorias">
    <h1 className="mb-5 text-2xl font-semibold tracking-tight sm:text-3xl">Avisos de vistorias</h1>
    <InspectionNav user={user} active="avisos"/>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Período dos avisos" className="flex gap-1 rounded-lg border bg-secondary p-1">
        <Link href="/vistorias/avisos" aria-current={!history?"page":undefined} className={tab+(!history?" bg-card text-primary shadow-sm":" text-muted-foreground hover:text-primary")}><Bell aria-hidden className="size-4"/>Atuais</Link>
        <Link href="/vistorias/avisos?historico=1" aria-current={history?"page":undefined} className={tab+(history?" bg-card text-primary shadow-sm":" text-muted-foreground hover:text-primary")}><History aria-hidden className="size-4"/>Histórico de avisos</Link>
      </nav>
      <span className="text-sm text-muted-foreground">{rows.length===100?"Últimos 100 avisos":rows.length===1?"1 aviso":rows.length+" avisos"}</span>
    </div>
    {canSend && <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground"><MessageCircle aria-hidden className="size-4 shrink-0 text-primary"/>Confirme o envio somente depois de enviar a mensagem no WhatsApp.</p>}
    <div className="@container">
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {!!rows.length && <div aria-hidden className="hidden grid-cols-[1.5fr_1fr_1fr_1rem] gap-4 border-b bg-secondary/70 px-5 py-3 text-xs font-semibold text-muted-foreground @[820px]:grid">
          <span>Aviso e vistoria</span><span>Destinatário</span><span>Situação e data</span>
        </div>}
        <ul className="divide-y">
          {!rows.length && <li className="grid justify-items-center gap-3 p-10 text-sm text-muted-foreground"><Inbox aria-hidden className="size-7"/>Nenhum aviso nesta seleção.</li>}
      {rows.map(r=>{
        const reservation=reservations.get("inspection-notice:"+r.id);
        const active=reservation?.success && reservation.data.expires>now?reservation.data:null;
        const phone=whatsappPhoneSchema.safeParse(r.recipient.phone??"");
        const inspection=r.event.inspection;
        const property=byId.get(inspection.propertyId);
        return <InspectionNoticeCard key={r.id} id={r.id} inspectionId={r.event.inspection.id} protocol={r.event.inspection.protocol}
          title={r.event.action} recipient={nameOf(r.recipient).name} role={roleLabels[r.recipientRole]}
          type={inspection.type} typeLabel={inspectionTypes[inspection.type]} created={dateTime.format(r.createdAt)}
          code={property?.code} address={property?property.address:"Imóvel indisponível no cadastro"}
          demo={process.env.WHATSAPP_DEMO==="1"} phone={canSend && phone.success?phone.data:null} message={canSend ? r.message + (property ? " Imóvel " + propertyCodeLabel(property.code) + "." : "") : ""} canSend={canSend} own={r.recipientId===user.id&&r.recipientRole===user.role}
          read={!!r.readAt} sent={!!r.sentAt} superseded={!!r.supersededAt}
          reservation={active?active.actor===user.id?"mine":"other":null}/>;
      })}
        </ul>
      </div>
    </div>
  </OperationShell>;
}
