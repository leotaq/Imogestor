import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { InspectionNav } from "@/components/inspections/navigation";
import { InspectionList } from "@/components/inspections/list";
import { requireUser } from "@/lib/access";
import { inspectionRoles, inspectionManagers } from "@/lib/roles";
import { inspectionStatuses, inspectionTypes } from "@/lib/inspections";
import { inspectionRows } from "@/lib/inspection-queries";

export const metadata:Metadata={title:"Vistorias"};
export default async function InspectionsPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  const user=await requireUser(inspectionRoles);
  const params=await searchParams, status=z.enum(Object.keys(inspectionStatuses) as [keyof typeof inspectionStatuses,...(keyof typeof inspectionStatuses)[]]).optional().catch(undefined).parse(params.status);
  const type=z.enum(Object.keys(inspectionTypes) as [keyof typeof inspectionTypes,...(keyof typeof inspectionTypes)[]]).optional().catch(undefined).parse(params.tipo);
  const propertyId=z.uuid().optional().catch(undefined).parse(params.imovel);
  const page=z.coerce.number().int().min(1).max(10000).catch(1).parse(params.pagina);
  const {total,rows}=await inspectionRows(user,{status:status??(propertyId?undefined:{notIn:["FINALIZADA","CANCELADA"]}),type,propertyId},(page-1)*30,30);
  function url(n:number) {
    const q=new URLSearchParams();
    if(status) q.set("status",status);
    if(type) q.set("tipo",type);
    if(propertyId) q.set("imovel",propertyId);
    q.set("pagina",String(n));return "/vistorias?"+q;
  }
  return <OperationShell user={user} section="vistorias">
    <h1 className="text-3xl font-semibold tracking-tight">Vistorias</h1>
    <p className="mt-2 mb-5 text-sm text-muted-foreground">{inspectionManagers.includes(user.role)?"Organize as visitas. A execução e os laudos ficam no SAMI.":"Agende suas visitas e informe a realização no SAMI."}</p>
    <InspectionNav user={user} active="lista"/>
    <form className="mb-5 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
      {propertyId && <input type="hidden" name="imovel" value={propertyId}/>}
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Situação<select name="status" defaultValue={status??""} className="h-10 rounded-md border bg-card px-3 text-sm text-foreground">
        <option value="">{propertyId?"Todas":"Em aberto"}</option>{Object.entries(inspectionStatuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">Tipo<select name="tipo" defaultValue={type??""} className="h-10 rounded-md border bg-card px-3 text-sm text-foreground">
        <option value="">Todos</option>{Object.entries(inspectionTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button className="h-10 rounded-md border bg-card px-5 text-sm font-semibold text-primary hover:bg-secondary">Filtrar</button>
      {(status || type || propertyId) && <Link href="/vistorias" className="px-2 py-2 text-sm text-primary underline">Limpar</Link>}
      <span className="self-center text-right text-sm text-muted-foreground sm:ml-auto sm:self-end sm:pb-2">{total} {total===1?"solicitação":"solicitações"}</span>
    </form>
    <InspectionList rows={rows}/>
    {total>30 && <nav aria-label="Páginas" className="mt-4 flex gap-3 text-sm">
      {page>1 && <Link href={url(page-1)}>Anterior</Link>}<span>Página {page} de {Math.ceil(total/30)}</span>
      {page*30<total && <Link href={url(page+1)}>Próxima</Link>}
    </nav>}
  </OperationShell>;
}
