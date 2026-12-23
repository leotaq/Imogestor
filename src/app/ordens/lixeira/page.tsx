import { executives } from "@/lib/roles";
import { PropertyCode } from "@/components/property-code";
import Link from "next/link";
import { ArrowLeft, Trash2 } from "lucide-react";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { StatusBadge } from "@/components/ticket-display";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { hydrateTickets, ticketSummary } from "@/lib/ticket-queries";
import { categories, dateTime } from "@/lib/tickets";
import { RestoreButton } from "./restore-button";

export const metadata = { title: "Lixeira de ordens" };
const size = 20;

export default async function TrashPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const user = await requireUser(executives);
  const params = await searchParams;
  const q = z.string().trim().max(120).catch("").parse(params.q);
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(params.page);
  const match = { contains: q, mode: "insensitive" as const };
  const rows = await getDatabase().ticket.findMany({
    where: { deletedAt: { not: null }, OR: q ? [{ protocol: match }, { description: match }] : undefined },
    select: { ...ticketSummary, deletedAt: true, updatedAt: true },
    orderBy: [{ deletedAt: "desc" }, { id: "desc" }], skip: (page - 1) * size, take: size + 1,
  });
  const orders = await hydrateTickets(rows.slice(0, size));
  const href = (n: number) => "/ordens/lixeira?" + new URLSearchParams({ q, page: String(n) });
  return <OperationShell user={user} section="lista">
    <Link href="/ordens" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" />Ordens de serviço</Link>
    <h1 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">Lixeira de ordens</h1>
    <p className="mt-2 text-sm text-muted-foreground">Restaure a ordem na etapa em que estava, com os anexos, orçamentos e pagamentos registrados.</p>
    <form action="/ordens/lixeira" className="my-5 flex flex-wrap gap-2">
      <Input type="search" name="q" aria-label="Buscar na lixeira" placeholder="Protocolo ou descrição" maxLength={120} className="min-w-44 flex-1" defaultValue={q} />
      <Button type="submit" variant="outline">Buscar</Button>
      {q && <Link href="/ordens/lixeira" className={buttonVariants({variant: "ghost"})}>Limpar</Link>}
    </form>
    <div className="divide-y rounded-xl border bg-card shadow-xs">
      {!orders.length && <p className="grid justify-items-center gap-3 p-10 text-sm text-muted-foreground"><Trash2 />{q || page > 1 ? "Nenhuma ordem encontrada." : "A lixeira está vazia."}</p>}
      {orders.map(order => <article key={order.id} className="grid items-center gap-4 p-4 sm:grid-cols-[1fr_auto] sm:p-5">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{order.protocol}</h2><StatusBadge covered={order.covered} status={order.status} ownerCompleted={order.ownerCompleted} paid={order.paid} /></div>
          <p className="text-sm font-medium wrap-anywhere">{categories[order.category]} · <PropertyCode code={order.property.code}/> · {order.property.title}</p>
          <p className="line-clamp-2 text-sm wrap-anywhere">{order.description}</p>
          <p className="text-xs text-muted-foreground">Excluída em {dateTime.format(order.deletedAt!)}</p>
          {order.status === "AGUARDANDO_APROVACAO" && <p className="text-sm font-medium">Após restaurar, gere um novo link de aprovação.</p>}
        </div>
        <RestoreButton id={order.id} protocol={order.protocol} version={order.updatedAt.toISOString()} />
      </article>)}
    </div>
    <nav className="mt-4 flex justify-between text-sm underline">
      {page > 1 && <Link href={href(page - 1)}>Anterior</Link>}
      {rows.length > size && <Link className="ml-auto" href={href(page + 1)}>Próxima</Link>}
    </nav>
  </OperationShell>;
}
