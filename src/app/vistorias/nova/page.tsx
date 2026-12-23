import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { InspectionNav } from "@/components/inspections/navigation";
import { InspectionRequestForm } from "@/components/inspections/request-form";
import { requireUser } from "@/lib/access";
import { inspectionManagers } from "@/lib/roles";
import { inspectionPeople } from "@/lib/inspection-queries";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { saoPauloDateInput } from "@/lib/tickets";

export default async function NewInspection({searchParams}:{searchParams:Promise<{imovel?:string}>}) {
  const user=await requireUser(inspectionManagers);
  const id=z.uuid().safeParse((await searchParams).imovel);
  const [inspectors,properties]=await Promise.all([inspectionPeople(),id.success?getNovabaseProperties([id.data]):Promise.resolve([])]);
  const p=properties[0];
  return <OperationShell user={user} section="vistorias">
    <h1 className="mb-5 text-2xl font-semibold tracking-tight sm:text-3xl">Nova solicitação de vistoria</h1>
    <InspectionNav user={user} active="nova"/>
    <InspectionRequestForm inspectors={inspectors} today={saoPauloDateInput(new Date())}
      initialProperty={p?{id:p.id,code:p.code,address:p.address}:undefined}/>
  </OperationShell>;
}
