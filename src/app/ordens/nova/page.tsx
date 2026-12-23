import { isExecutive } from "@/lib/roles";
import { serviceHours } from "@/lib/sla";
import { activeManagers } from "@/lib/assignments";
import { internalReady } from "@/lib/internal-orders";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OperationShell } from "@/components/operation-shell";
import { NewOrderForm } from "@/components/order-forms";
import { requireUser } from "@/lib/access";
import { internalRoles, managementRoles } from "@/lib/roles";
import { propertySearchLimit, searchNovabaseProperties } from "@/lib/novabase-catalog";
import { getDatabase } from "@/lib/db";
import { contactFields } from "@/lib/contacts";
import { z } from "zod";

export const metadata: Metadata = { title: "Nova ordem de serviço" };

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ imovel?: string; contato?: string }> }) {
  const user = await requireUser(internalRoles);
  const canEditProperties = managementRoles.includes(user.role);
  const managers = (user.role==="GESTOR" || isExecutive(user.role)) && await internalReady() ? await activeManagers(getDatabase()) : undefined;
  const params = await searchParams;
  const id = z.uuid().safeParse(params.contato);
  const contact = id.success ? await getDatabase().contact.findUnique({ where: { id: id.data }, select: contactFields }) : null;
  const search = z.string().trim().max(120).catch("").parse(params.imovel);
  const matches = await searchNovabaseProperties(search, propertySearchLimit + 1);
  const properties = matches.slice(0, propertySearchLimit);

  return (
    <OperationShell user={user} section="nova">
      <Link href="/ordens" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Ordens de serviço
      </Link>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Nova ordem de serviço</h1>
        <p className="mt-2 text-sm text-muted-foreground">Informe o imóvel e descreva o problema de manutenção.</p>
      </header>
      <section className="max-w-3xl rounded-xl border bg-card p-4 shadow-xs sm:p-6" aria-label="Abertura de ordem de serviço">
        <NewOrderForm hours={await serviceHours()} managers={managers} key={contact?.id} initialContact={contact} initialSearch={search} more={matches.length > propertySearchLimit} properties={properties} canEditProperties={canEditProperties} />
      </section>
    </OperationShell>
  );
}
