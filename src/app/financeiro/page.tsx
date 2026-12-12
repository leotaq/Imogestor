import Link from "next/link";
import { OperationShell } from "@/components/operation-shell";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { received, documentLog, paymentGroup } from "@/lib/finance";
import { dateTime, currency, paymentDocuments, responsibilities } from "@/lib/tickets";
import { getAccountNames, accountIdentity } from "@/lib/novabase-catalog";
import { DocumentForm } from "./document-form";

export const metadata = { title: "Financeiro" };
const labels = { todos: "Total aprovado", previstos: "Serviços em andamento", pendentes: "A pagar", pagos: "Pagos" };

export default async function Finance({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const user = await requireUser(managementRoles);
  const raw = (await searchParams).grupo;
  const grupo = typeof raw === "string" ? raw : undefined;
  const group = grupo && (Object.hasOwn(labels, grupo) || grupo === "documentos") ? grupo : "todos";
  const quotes = await getDatabase().quote.findMany({
    where: { status: "APROVADO", ticket: { status: { not: "CANCELADO" } } },
    orderBy: [{ approvedAt: "desc" }, { id: "desc" }],
    select: { id: true, totalCost: true, provider: { select: accountIdentity }, ticket: { select: {
      id: true, protocol: true, status: true, paymentPaidAt: true, paymentPayer: true, paymentDocument: true,
      logs: { where: documentLog, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1,
        select: { id: true, details: true, action: true } },
    } } },
  });
  const rows = quotes.map(({ ticket, ...quote }) => {
    const doc = ticket.paymentDocument;
    const needed = doc === "NOTA_FISCAL" || doc === "RECIBO";
    const log = ticket.logs[0];
    return { ...quote, ticket, needed, log, done: log?.action === received,
      stage: paymentGroup(ticket.paymentPaidAt, ticket.status) };
  });
  const docs = rows.filter(row => row.needed && !row.done);
  const selected = group === "documentos" ? docs : rows.filter(row => group === "todos" || row.stage === group);
  const nameOf = await getAccountNames(selected.map(row => row.provider));
  return <OperationShell user={user} section="financeiro">
    <h1 className="text-3xl font-semibold tracking-tight">Financeiro</h1>
    <p className="mt-2 text-sm text-muted-foreground">Orçamentos aprovados de todo o período, exceto ordens canceladas. O solicitante ou prestador confirma o pagamento na ordem.</p>
    <nav aria-label="Situação financeira" className="my-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Object.entries(labels).map(([key, label]) => {
        const matches = rows.filter(row => key === "todos" || row.stage === key);
        const cents = matches.reduce((n, row) => n + row.totalCost.times(100).toNumber(), 0);
        return <Link key={key} href={"/financeiro?grupo=" + key} aria-current={group === key ? "page" : undefined}
          className="rounded-xl border bg-card p-4 text-sm aria-[current]:border-primary aria-[current]:ring-1 aria-[current]:ring-primary">
          {label} · {matches.length}<strong className="mt-2 block text-xl text-primary">{currency.format(cents / 100)}</strong>
        </Link>;
      })}
    </nav>
    <Link href="/financeiro?grupo=documentos" className="inline-flex min-h-11 items-center rounded-lg bg-secondary px-4 text-sm font-semibold text-primary">Notas e recibos pendentes · {docs.length}</Link>
    <h2 className="my-4 text-lg font-semibold">{group === "documentos" ? "Documentos pendentes" : labels[group as keyof typeof labels]}</h2>
    <ul className="space-y-3">
      {selected.map(({ id, ticket, stage, provider, totalCost, needed, done, log }) => <li key={id} className="rounded-xl border bg-card p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={"/ordens/" + ticket.id} className="font-semibold text-primary underline">{ticket.protocol} · {nameOf(provider).name}</Link>
          <strong>{currency.format(totalCost.toNumber())}</strong>
        </div>
        <p className="my-2 text-muted-foreground">{ticket.paymentPaidAt ? "Pago em " + dateTime.format(ticket.paymentPaidAt) : stage === "pendentes" ? labels.pendentes : labels.previstos} · {ticket.paymentPayer ? "Pagamento pelo " + responsibilities[ticket.paymentPayer].toLowerCase() : "Pagador a definir"}</p>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <span className="break-all">{done ? "Recebido · " + log.details : ticket.paymentDocument ? paymentDocuments[ticket.paymentDocument] : "Documento a definir"}</span>
          {needed && <DocumentForm key={log?.id ?? "novo"} version={log?.id ?? ""} id={ticket.id} done={done} />}
        </div>
      </li>)}
    </ul>
    {!selected.length && <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">Nenhum registro nesta seleção.</p>}
  </OperationShell>;
}
