import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CircleAlert, ClipboardList, Hourglass, Wallet } from "lucide-react";
import { OperationShell, NewTicketLink } from "@/components/operation-shell";
import { TicketTable } from "@/components/ticket-display";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDashboard } from "@/lib/ticket-queries";
import { currency, statuses } from "@/lib/tickets";

export const metadata: Metadata = { title: "Visão geral" };

export default async function ManagementPage() {
  const user = await requireUser(managementRoles);
  const dashboard = await getDashboard();
  const metrics = [
    { title: "Chamados abertos", value: dashboard.open, icon: ClipboardList, tone: "bg-emerald-50 text-emerald-800", text: "Ordens em andamento", href: "/ordens" },
    { title: "SLA atrasado", value: dashboard.overdue, icon: CircleAlert, tone: "bg-red-50 text-red-800", text: "Ordens abertas fora do prazo" },
    { title: "Aguardando aprovação", value: dashboard.awaiting, icon: Hourglass, tone: "bg-amber-50 text-amber-900", text: "Pendentes de decisão", href: "/ordens?status=AGUARDANDO_APROVACAO" },
    { title: "Custo aprovado no mês", value: currency.format(dashboard.spent), icon: Wallet, tone: "bg-sky-50 text-sky-800", text: "Orçamentos aprovados" },
  ];
  const total = dashboard.distribution.reduce((sum, group) => sum + group._count._all, 0);

  return (
    <OperationShell user={user} section="dashboard">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Visão geral</h1>
          <p className="mt-2 text-sm text-muted-foreground">Acompanhe prazos, aprovações e custos de manutenção.</p>
        </div>
        <NewTicketLink />
      </header>
      <section aria-label="Indicadores de manutenção" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ title, value, icon: Icon, tone, text, href }) => (
          <article key={title} className="min-w-0 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm leading-tight font-medium text-muted-foreground">
                {href ? <Link href={href} className="hover:text-primary hover:underline">{title}</Link> : title}
              </h2>
              <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="size-4" aria-hidden="true" /></span>
            </div>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{text}</p>
          </article>
        ))}
      </section>
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(16rem,1fr)]">
        <section className="min-w-0 rounded-xl border bg-card shadow-xs" aria-labelledby="pendencias">
          <header className="flex flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-5">
            <div>
              <h2 id="pendencias" className="text-lg font-semibold tracking-tight">Pendências</h2>
              <p className="mt-1 text-xs text-muted-foreground">Ordens abertas por prazo de SLA</p>
            </div>
            <Link href="/ordens" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
              Ver ordens <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </header>
          <TicketTable tickets={dashboard.pending} now={dashboard.now} compact />
        </section>
        <section className="rounded-xl border bg-card p-5 shadow-xs" aria-labelledby="distribuicao">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 id="distribuicao" className="text-lg font-semibold tracking-tight">Ordens por status</h2>
              <p className="mt-1 text-xs text-muted-foreground">{total} {total === 1 ? "ordem registrada" : "ordens registradas"}</p>
            </div>
            <Link href="/ordens?view=quadro" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
              Kanban <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <ul className="mt-5 space-y-3.5">
            {Object.entries(statuses).map(([status, label]) => {
              const count = dashboard.distribution.find((group) => group.status === status)?._count._all ?? 0;
              return <li key={status}>
                <Link href={`/ordens?status=${status}`} className="flex justify-between gap-2 text-xs hover:underline">
                  <span>{label}</span><span className="font-semibold text-primary tabular-nums">{count}</span>
                </Link>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <div className="h-full rounded-full bg-[#55916e]" style={{ width: `${total ? count / total * 100 : 0}%` }} />
                </div>
              </li>;
            })}
          </ul>
        </section>
      </div>
    </OperationShell>
  );
}
