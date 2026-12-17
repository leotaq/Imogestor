import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { TicketTable } from "@/components/ticket-display";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { currentTicketTime, hydrateTickets, ticketSummary } from "@/lib/ticket-queries";
import { currency, dateTime, propertyAddress } from "@/lib/tickets";
import { PropertyFormSection } from "@/components/property-editor";

export const metadata: Metadata = { title: "Ficha do imóvel" };
const pageSize = 20;

export default async function PropertyPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }>;
}) {
  const user = await requireUser(managementRoles);
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [property] = await getNovabaseProperties([id.data]);
  if (!property) notFound();

  const db = getDatabase();
  const requestedPage = z.coerce.number().int().min(1).max(100000).catch(1).parse((await searchParams).page);
  const where = { deletedAt: null, sourcePropertyId: property.id };
  const [total, spending, eligible] = await Promise.all([
    db.ticket.count({ where }),
    db.quote.aggregate({
      where: { status: "APROVADO", ticket: { ...where, status: { not: "CANCELADO" } } },
      _sum: { totalCost: true },
    }),
    db.quote.findMany({
      where: { status: "APROVADO", warrantyDays: { gt: 0 }, ticket: { ...where, status: "FINALIZADO", finalizedAt: { not: null } } },
      select: { id: true, description: true, warrantyDays: true, ticket: { select: { id: true, protocol: true, finalizedAt: true } } },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const rows = await db.ticket.findMany({
    where, select: ticketSummary, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize, take: pageSize,
  });
  const tickets = await hydrateTickets(rows);
  const now = currentTicketTime();
  const warranties = eligible.flatMap((quote) => {
    if (!quote.ticket.finalizedAt) return [];
    const ends = new Date(quote.ticket.finalizedAt.getTime() + quote.warrantyDays * 86_400_000);
    return ends.getTime() > now ? [{ ...quote, ends }] : [];
  }).sort((a, b) => a.ends.getTime() - b.ends.getTime());

  return <OperationShell user={user} section="imoveis">
    <Link href="/imoveis" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
      <ArrowLeft className="size-4" aria-hidden="true" /> Imóveis
    </Link>
    <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Ficha do imóvel · {property.code}</h1>
    <p className="mt-2 text-sm text-muted-foreground">{propertyAddress(property.address, property.city)}</p>
    <div className="mt-5"><PropertyFormSection initial={property} /></div>
    <dl className="my-5 grid gap-3 sm:grid-cols-3">
      {[["Ordens registradas", total], ["Gasto acumulado aprovado", currency.format(Number(spending._sum.totalCost ?? 0))],
        ["Garantias vigentes", warranties.length]].map(([label, value]) => <div key={label} className="rounded-xl border bg-card p-4">
        <dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd>
      </div>)}
    </dl>
    <section className="mb-5 overflow-hidden rounded-xl border bg-card">
      <h2 className="p-4 text-lg font-semibold">Histórico de ordens</h2>
      <TicketTable tickets={tickets} now={now} />
      {totalPages > 1 && <nav aria-label="Paginação do histórico" className="flex flex-wrap gap-2 border-t p-3">
        {page > 1 && <Link href={`?page=${page - 1}`} className={buttonVariants({ variant: "outline" })}>Anterior</Link>}
        {page < totalPages && <Link href={`?page=${page + 1}`} className={buttonVariants({ variant: "outline" })}>Próxima</Link>}
      </nav>}
    </section>
    <section className="rounded-xl border bg-card p-4">
      <h2 className="text-lg font-semibold">Garantias vigentes</h2>
      {warranties.length ? <ul className="mt-3 divide-y">
        {warranties.map((warranty) => <li key={warranty.id} className="py-3 text-sm">
          <Link href={`/ordens/${warranty.ticket.id}`} className="font-semibold text-primary hover:underline">{warranty.ticket.protocol}</Link>
          <span className="ml-2 text-muted-foreground">Até {dateTime.format(warranty.ends)}</span>
          <p className="mt-1 break-words">{warranty.description}</p>
        </li>)}
      </ul> : <p className="mt-2 text-sm text-muted-foreground">Nenhuma garantia vigente.</p>}
    </section>
  </OperationShell>;
}
