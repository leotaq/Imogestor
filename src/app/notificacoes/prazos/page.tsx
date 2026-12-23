import Link from "next/link";
import { OperationShell } from "@/components/operation-shell";
import { requireUser } from "@/lib/access";
import { serviceHours } from "@/lib/sla";
import { Defaults } from "@/components/service-deadlines";

export default async function DeadlinesPage() {
  const user=await requireUser(["ADMIN"]);
  return <OperationShell user={user} section="avisos">
    <Link href="/notificacoes" className="text-sm text-primary">← Central de notificações</Link>
    <h1 className="my-4 text-2xl font-semibold tracking-tight sm:text-3xl">Prazos de atendimento</h1>
    <Defaults hours={await serviceHours()}/>
  </OperationShell>;
}
