import {HrOverview} from "@/components/hr-overview";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ArrowRight, CircleAlert, ClipboardList, Hourglass, CalendarClock, Wallet, ArrowUpRight } from "lucide-react";
import { OperationShell, NewTicketLink } from "@/components/operation-shell";
import { TicketTable } from "@/components/ticket-display";
import { requireOverview } from "@/lib/access";
import { buttonVariants } from "@/components/ui/button";
import { internalRoles, managementRoles } from "@/lib/roles";
import { getDashboard } from "@/lib/ticket-queries";
import { currency, statuses, saoPauloDateInput, shortDate, dateTime } from "@/lib/tickets";

export const metadata: Metadata = { title: "Visão geral" };

export default async function ManagementPage() {
  const user = await requireOverview(internalRoles);
  if(user.role==="RH")return <HrOverview user={user} section="dashboard"/>;
  const dashboard = await getDashboard(user);
  const metrics = [
    { title: "Ordens abertas", value: dashboard.open, icon: ClipboardList, tone: "bg-emerald-50 text-emerald-800", text: "Até a confirmação do pagamento", fila: "abertas" },
    { title: "Atrasadas", value: dashboard.overdue, icon: CircleAlert, tone: "bg-red-50 text-red-800", text: "Prazo de atendimento vencido", fila: "atrasadas" },
    { title: "Vencem hoje", value: dashboard.due, icon: CalendarClock, tone: "bg-amber-50 text-amber-900", text: "Ainda dentro do prazo", fila: "hoje" },
    { title: "Serviços pendentes", value: dashboard.waiting, icon: Hourglass, tone: "bg-sky-50 text-sky-800", text: "Aguardam início da execução", fila: "pendentes" },
  ];
  const entries = dashboard.counts.reduce((a, b) => a + b, 0);
  const peak = Math.max(1, ...dashboard.counts);
  const total = dashboard.distribution.reduce((sum, group) => sum + group._count._all, 0);

  return (
    <OperationShell user={user} section="dashboard">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Visão geral</h1>
          <p className="mt-2 text-sm text-muted-foreground">Manutenções · {dateTime.format(dashboard.now)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {managementRoles.includes(user.role) && <Link className={buttonVariants({variant:"outline",className:"h-10 bg-card"})} href="/vistorias/agenda"><CalendarDays aria-hidden/>Agenda de vistorias</Link>}
          <NewTicketLink />
        </div>
      </header>
      <section aria-label="Indicadores de manutenção" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(({ title, value, icon: Icon, tone, text, fila }) => (
          <Link href={`/ordens?fila=${fila}`} key={title} className="group min-w-0 rounded-xl border bg-card p-3 shadow-xs transition hover:border-primary/50 hover:shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm leading-tight font-medium text-muted-foreground">
                {title}
              </h2>
              <span className={`grid size-7 sm:size-9 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="size-4" aria-hidden="true" /></span>
            </div>
            <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
            <p className="mt-2 text-xs text-muted-foreground">{text}</p>
          </Link>
        ))}
      </section>
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,1fr)]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-xl border bg-card p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight">Demanda dos últimos 7 dias</h2>
              <span className="text-sm font-semibold text-primary">{entries} {entries === 1 ? "nova ordem" : "novas ordens"}</span>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1 border-b border-dashed border-border pb-1">
              {dashboard.days.map((day, i) => <Link key={day.getTime()} href={`/ordens?dia=${saoPauloDateInput(day)}`}
                title={shortDate.format(day)} className="flex h-32 flex-col items-center justify-end gap-1 rounded-md py-1 text-xs hover:bg-secondary">
                <span className="font-semibold tabular-nums">{dashboard.counts[i]}</span>
                <span className={`w-2/3 max-w-10 rounded-t-md ${dashboard.counts[i] ? "bg-primary" : "bg-border"}`}
                  style={{ height: Math.max(2, 72 * dashboard.counts[i] / peak) }} />
                <span className="text-muted-foreground">{i === 6 ? "Hoje" : saoPauloDateInput(day).slice(5).split("-").reverse().join("/")}</span>
              </Link>)}
            </div>
          </section>
        <section className="min-w-0 rounded-xl border bg-card shadow-xs" aria-labelledby="pendencias">
          <header className="flex flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-5">
            <div>
              <h2 id="pendencias" className="text-lg font-semibold tracking-tight">Ordens por prazo</h2>
              <p className="mt-1 text-xs text-muted-foreground">Até 6 ordens, das mais atrasadas ao próximo vencimento</p>
            </div>
            <Link href="/ordens?fila=abertas" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
              Ver ordens <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </header>
          <TicketTable tickets={dashboard.pending} now={dashboard.now} compact />
        </section>
        </div>
        <div className="space-y-5">
          <Link href="/ordens?fila=urgentes" className="flex items-center justify-between gap-2 rounded-xl bg-primary p-5 text-sm font-medium text-primary-foreground">
            <span><strong className="mr-2 text-2xl">{dashboard.urgent}</strong> Prioridade alta ou emergencial</span><ArrowUpRight className="size-5 shrink-0" />
          </Link>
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
                <Link href={`/ordens?status=${status}`} className="flex min-h-7 items-center justify-between gap-2 text-sm hover:underline">
                  <span>{label}</span><span className="font-semibold text-primary tabular-nums">{count}</span>
                </Link>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <div className="h-full rounded-full bg-[#55916e]" style={{ width: `${total ? count / total * 100 : 0}%` }} />
                </div>
              </li>;
            })}
          </ul>
        </section>
        {dashboard.spent !== null && <Link href="/financeiro" className="block rounded-xl border bg-card p-5 shadow-xs hover:border-primary">
          <span className="flex items-center gap-2 text-sm font-medium"><Wallet className="size-4" /> Aprovado neste mês <ArrowRight className="ml-auto size-4" /></span>
          <strong className="mt-2 block text-2xl text-primary">{currency.format(dashboard.spent)}</strong>
          <span className="text-xs text-muted-foreground">Ver pagamentos, notas e recibos</span>
        </Link>}
        </div>
      </div>
    </OperationShell>
  );
}
