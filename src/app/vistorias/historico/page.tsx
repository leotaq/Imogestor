import Link from "next/link";
import { CheckCircle2, History, XCircle } from "lucide-react";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { InspectionNav } from "@/components/inspections/navigation";
import { InspectionList } from "@/components/inspections/list";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { inspectionRoles } from "@/lib/roles";
import { inspectionRows, inspectionScope } from "@/lib/inspection-queries";
import { buttonVariants } from "@/components/ui/button";

const filters = [
  { value: "", label: "Todas", icon: History },
  { value: "FINALIZADA", label: "Finalizadas", icon: CheckCircle2 },
  { value: "CANCELADA", label: "Canceladas", icon: XCircle },
] as const;
const size = 30;

export default async function InspectionHistory({ searchParams }: {
  searchParams: Promise<{ pagina?: string; situacao?: string }>;
}) {
  const user = await requireUser(inspectionRoles);
  const params = await searchParams;
  const status = filters.find(f => f.value === params.situacao)?.value ?? "";
  const closed = { in: ["FINALIZADA", "CANCELADA"] as ("FINALIZADA" | "CANCELADA")[] };
  const counts = await getDatabase().inspection.groupBy({
    by: ["status"], where: { AND: [inspectionScope(user), { status: closed }] }, _count: true,
  });
  const count = (key: string) => counts.reduce((n, r) => n + (!key || key === r.status ? r._count : 0), 0);
  const pages = Math.max(1, Math.ceil(count(status) / size));
  const page = Math.min(pages, z.coerce.number().int().positive().catch(1).parse(params.pagina));
  const { rows } = await inspectionRows(user, { status: status || closed }, (page - 1) * size, size, "history");
  const url = (key: string, n = 1) => {
    const query = new URLSearchParams();
    if (key) query.set("situacao", key);
    if (n > 1) query.set("pagina", String(n));
    return "/vistorias/historico" + (query.size ? "?" + query.toString() : "");
  };
  return <OperationShell user={user} section="vistorias">
    <h1 className="mb-5 text-2xl font-semibold tracking-tight sm:text-3xl">Histórico de vistorias</h1>
    <InspectionNav user={user} active="historico"/>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Resultado da vistoria" className="flex w-full rounded-lg border bg-secondary p-1 sm:w-auto sm:gap-1">
        {filters.map(({ value, label, icon: Icon }) =>
          <Link key={value} href={url(value)} aria-current={status === value ? "page" : undefined}
            className={`flex flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-xs font-medium sm:flex-none sm:flex-row sm:whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm ${status === value ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-primary"}`}>
            <Icon aria-hidden className="size-4 shrink-0"/>
            <span>{label} <span className="ml-0.5 tabular-nums">{count(value)}</span></span>
          </Link>
        )}
      </nav>
      <p className="text-sm text-muted-foreground">Atualizações mais recentes primeiro</p>
    </div>
    <InspectionList rows={rows} history/>
    {pages > 1 && <nav className="mt-4 flex items-center gap-3 text-sm" aria-label="Páginas do histórico">
      {page > 1 && <Link className={buttonVariants({size:"sm",variant:"outline"})} href={url(status,page-1)}>Anterior</Link>}
      <span>Página {page} de {pages}</span>
      {page < pages && <Link className={buttonVariants({size:"sm",variant:"outline"})} href={url(status,page+1)}>Próxima</Link>}
    </nav>}
  </OperationShell>;
}
