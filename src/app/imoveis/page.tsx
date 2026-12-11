import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { searchNovabaseProperties } from "@/lib/novabase-catalog";
import { propertyAddress } from "@/lib/tickets";

export const metadata: Metadata = { title: "Imóveis" };
const pageSize = 30;
const filters = z.object({
  q: z.string().trim().max(120).catch("").default(""),
  page: z.coerce.number().int().min(1).max(10000).catch(1).default(1),
});

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(managementRoles);
  const { q, page } = filters.parse(await searchParams);
  const properties = await searchNovabaseProperties(q, pageSize + 1, (page - 1) * pageSize);
  const urlFor = (page: number) => `/imoveis?${new URLSearchParams({ q, page: String(page) })}`;

  return <OperationShell user={user} section="imoveis">
    <header className="mb-5">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Imóveis</h1>
      <p className="mt-2 text-sm text-muted-foreground">Consulte o histórico de manutenção no cadastro da imobiliária.</p>
    </header>
    <form action="/imoveis" className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border bg-card p-4">
      <label htmlFor="busca-imovel" className="w-full text-sm font-medium">Código SAMI ou endereço</label>
      <Input id="busca-imovel" name="q" maxLength={120} defaultValue={q} className="h-10 min-w-40 flex-1" />
      <Button type="submit" className="h-10">Buscar imóvel</Button>
    </form>
    <ul className="divide-y rounded-xl border bg-card">
      {properties.slice(0, pageSize).map((property) => <li key={property.id}>
        <Link href={`/imoveis/${property.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-secondary/40">
          <div>
            <p className="text-sm font-semibold text-primary">{property.code}</p>
            <p className="mt-1 text-sm">{propertyAddress(property.address, property.city)}</p>
          </div>
          <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </li>)}
      {!properties.length && <li className="p-5 text-sm text-muted-foreground">Nenhum imóvel encontrado.</li>}
    </ul>
    <nav aria-label="Paginação dos imóveis" className="mt-4 flex flex-wrap items-center gap-2">
      {page > 1 && <Link href={urlFor(page - 1)} className={buttonVariants({ variant: "outline" })}>Anterior</Link>}
      {properties.length > pageSize && <Link href={urlFor(page + 1)} className={buttonVariants({ variant: "outline" })}>Próxima</Link>}
    </nav>
  </OperationShell>;
}
