import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OperationShell } from "@/components/operation-shell";
import { NewOrderForm } from "@/components/order-forms";
import { requireUser } from "@/lib/access";
import { internalRoles, managementRoles } from "@/lib/roles";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { propertySearchLimit, searchNovabaseProperties } from "@/lib/novabase-catalog";
import { z } from "zod";

export const metadata: Metadata = { title: "Nova ordem de serviço" };

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ imovel?: string }> }) {
  const user = await requireUser(internalRoles);
  const canEditProperties = managementRoles.includes(user.role);
  const search = z.string().trim().max(120).catch("").parse((await searchParams).imovel);
  const matches = await searchNovabaseProperties(search, propertySearchLimit + 1);
  const properties = matches.slice(0, propertySearchLimit);

  return (
    <OperationShell user={user} section="nova">
      <Link href="/ordens" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Ordens de serviço
      </Link>
      <header className="mb-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Nova ordem de serviço</h1>
        <p className="mt-2 text-sm text-muted-foreground">Informe o imóvel e descreva o problema de manutenção.</p>
      </header>
      <section className="max-w-3xl rounded-xl border bg-card p-4 shadow-xs sm:p-6" aria-label="Abertura de ordem de serviço">
        <form action="/ordens/nova" className="mb-4 border-b pb-4">
          <label htmlFor="imovel-busca" className="text-sm font-medium">Buscar no cadastro de imóveis</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <Input id="imovel-busca" name="imovel" maxLength={120} defaultValue={search}
              placeholder="Código SAMI ou endereço" className="min-w-40 flex-1" />
            <Button type="submit" variant="outline">Buscar imóvel</Button>
          </div>
          {matches.length > propertySearchLimit && <p className="mt-2 text-xs text-muted-foreground">Mostrando {propertySearchLimit} imóveis. Use a busca para encontrar outros registros do cadastro.</p>}
        </form>
        {!properties.length && <p className="mb-4 text-sm text-muted-foreground">Nenhum imóvel encontrado. {canEditProperties
          ? "Você pode cadastrá-lo abaixo." : "Confira a busca ou peça o cadastro ao gestor de locações."}</p>}
        <NewOrderForm key={search} properties={properties} canEditProperties={canEditProperties} />
      </section>
    </OperationShell>
  );
}
