import { PropertyCode } from "@/components/property-code";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ClipboardList, House, Search, Wrench } from "lucide-react";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { searchNovabaseProperties } from "@/lib/novabase-catalog";
import { getDatabase } from "@/lib/db";

export const metadata: Metadata = { title: "Imóveis" };
const pageSize = 30;
const filters = z.object({
  q: z.string().trim().max(120).catch("").default(""),
  page: z.coerce.number().int().min(1).max(10000).catch(1).default(1),
});

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser([...managementRoles,"RH"]);
  const { q, page } = filters.parse(await searchParams);
  const properties = await searchNovabaseProperties(q, pageSize + 1, (page - 1) * pageSize);
  const urlFor = (page: number) => `/imoveis?${new URLSearchParams({ q, page: String(page) })}`;

  const visible = properties.slice(0,pageSize);
  const ids = visible.map(p => p.id);
  const db = getDatabase();
  const [orders,visits] = await Promise.all([
    db.ticket.groupBy({
      by: ["sourcePropertyId"], _count: true,
      where: { sourcePropertyId: { in: ids }, deletedAt: null, status: { notIn: ["FINALIZADO","CANCELADO"] } },
    }),
    db.inspection.groupBy({
      by: ["propertyId"], _count: true,
      where: { propertyId: { in: ids }, status: { notIn: ["FINALIZADA","CANCELADA"] } },
    }),
  ]);
  const orderCounts = new Map(orders.map(r => [r.sourcePropertyId,r._count]));
  const visitCounts = new Map(visits.map(r => [r.propertyId,r._count]));
  const columns = "@[760px]:grid-cols-[minmax(0,1fr)_10rem_10rem_1rem] @[760px]:items-center @[760px]:gap-4";
  const more = properties.length > pageSize;
  const first = (page-1)*pageSize+1;

  return <OperationShell user={user} section="imoveis">
    <header className="mb-5">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Imóveis</h1>
      <p className="mt-2 text-sm text-muted-foreground">Abra a ficha para consultar vistorias, manutenções e garantias.</p>
    </header>
    <form key={q} action="/imoveis" className="mb-5 flex flex-wrap items-end gap-3">
      <label htmlFor="busca-imovel" className="grid w-full gap-1.5 text-xs font-medium text-muted-foreground sm:max-w-md sm:flex-1">
        COD ou endereço
        <Input id="busca-imovel" type="search" name="q" maxLength={120} defaultValue={q} placeholder="Digite o COD ou endereço" className="h-10 bg-card text-foreground"/>
      </label>
      <Button type="submit" className="h-10"><Search aria-hidden/>Buscar imóvel</Button>
      {q && <Link href="/imoveis" className="py-2 text-sm font-medium text-primary underline underline-offset-4">Limpar</Link>}
      {!!visible.length && <span className="ml-auto py-2 text-sm text-muted-foreground">
        {more || page>1 ? `Exibindo ${first}–${first+visible.length-1}` : visible.length===1 ? "1 imóvel" : `${visible.length} imóveis`}
      </span>}
    </form>
    <div className="@container">
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {!!visible.length && <div aria-hidden className={`hidden border-b bg-secondary/70 px-5 py-3 text-xs font-semibold text-muted-foreground @[760px]:grid ${columns}`}>
          <span>Imóvel e endereço</span>
          <span className="flex items-center gap-2"><Wrench aria-hidden className="size-4"/>Ordens em aberto</span>
          <span className="flex items-center gap-2"><ClipboardList aria-hidden className="size-4"/>Vistorias em aberto</span>
        </div>}
        <ul className="divide-y">
          {visible.map(property => {
            const orders = orderCounts.get(property.id) ?? 0;
            const visits = visitCounts.get(property.id) ?? 0;
            return <li key={property.id}>
              <Link href={`/imoveis/${property.id}`} className={`group relative grid grid-cols-2 gap-3 px-5 py-4 text-sm transition-colors hover:bg-secondary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${columns}`}>
                <div className="col-span-2 flex min-w-0 items-center gap-3 pr-4 @[760px]:col-span-1">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><House aria-hidden className="size-5"/></span>
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-semibold group-hover:text-primary">{property.address}</p>
                    <p className="mt-1 text-xs text-muted-foreground"><PropertyCode code={property.code}/> {[property.neighborhood,property.city].filter(Boolean).map((part,i)=><span key={i}> · {part}</span>)}</p>
                  </div>
                </div>
                {[[orders,"Ordens em aberto"],[visits,"Vistorias em aberto"]].map(([value,label])=>
                  <div key={label} className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="@[760px]:sr-only">{label}</span>
                    <span className={`rounded-full px-2.5 py-1 font-semibold tabular-nums ${value ? "bg-secondary text-primary" : "bg-background text-muted-foreground"}`}>{value}</span>
                  </div>)}
                <ChevronRight aria-hidden className="absolute right-4 top-6 size-4 text-muted-foreground group-hover:text-primary @[760px]:static"/>
              </Link>
            </li>;
          })}
          {!visible.length && <li className="grid justify-items-center gap-2 p-8 text-sm text-muted-foreground">
            <Search aria-hidden className="size-6"/>Nenhum imóvel encontrado.
            {q && <Link href="/imoveis" className="font-medium text-primary underline">Ver todos os imóveis</Link>}
          </li>}
        </ul>
      </div>
    </div>
    {(page>1 || more) && <nav aria-label="Paginação dos imóveis" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
      {page>1 && <Link href={urlFor(page-1)} className={buttonVariants({variant:"outline",size:"sm"})}>Anterior</Link>}
      <span>Página {page}</span>
      {more && <Link href={urlFor(page+1)} className={buttonVariants({variant:"outline",size:"sm"})}>Próxima</Link>}
    </nav>}
  </OperationShell>;
}
