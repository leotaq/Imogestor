import type { Metadata } from "next";
import Link from "next/link";
import { Columns3, List, Search, Trash2 } from "lucide-react";
import type { TicketStatus } from "@/generated/prisma/enums";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NewTicketLink, OperationShell } from "@/components/operation-shell";
import { TicketTable } from "@/components/ticket-display";
import { Kanban } from "@/components/kanban";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { providerKanbanStatuses, ticketStatusFilter, transitionChoices } from "@/lib/ticket-policy";
import { internalRoles, managementRoles } from "@/lib/roles";
import { buildTicketFilter, currentTicketTime, hydrateTickets, ticketSummary } from "@/lib/ticket-queries";
import { categories, statuses, urgencies, queues, parseSaoPauloDate, shortDate } from "@/lib/tickets";
import { ticketFilters } from "@/lib/ticket-validation";

export const metadata: Metadata = { title: "Ordens de serviço" };
const pageSize = 20;
const columnSize = 30;

const filterControls = [
  { name: "status", label: "Status", options: statuses },
  { name: "urgency", label: "Urgência", options: urgencies },
  { name: "category", label: "Categoria", options: categories },
] as const;

export default async function TicketsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const internal = internalRoles.includes(user.role);
  const parsedFilters = ticketFilters.parse(await searchParams);
  const allowedStatuses = user.role === "PRESTADOR" ? providerKanbanStatuses : Object.keys(statuses) as TicketStatus[];
  const filters = {
    ...parsedFilters,
    contato: internal ? parsedFilters.contato : undefined,
    escopo: internal ? parsedFilters.escopo : undefined,
    status: parsedFilters.status && allowedStatuses.includes(parsedFilters.status) ? parsedFilters.status : undefined,
  };
  const contact = filters.contato ? await getDatabase().contact.findUnique({ where: { id: filters.contato }, select: { name: true, kind: true } }) : null;
  const where = await buildTicketFilter(user, filters.view === "quadro" ? { ...filters, status: undefined } : filters);
  const db = getDatabase();
  const now = currentTicketTime();

  function filterUrl(view: "lista" | "quadro", page = 1, scope: "minhas" | "todas" = filters.escopo ?? "todas") {
    const params = new URLSearchParams();
    const values = { ...filters, view, page, escopo: scope === "minhas" ? scope : undefined };
    for (const [key, value] of Object.entries(values)) {
      if (value && !(key === "page" && value === 1) && !(key === "view" && value === "lista")) params.set(key, String(value));
    }
    return params.size ? `/ordens?${params}` : "/ordens";
  }

  function listUrl(status: TicketStatus) {
    const params = new URLSearchParams(filterUrl("lista").split("?")[1]);
    params.set("status", status);
    return "/ordens?" + params;
  }

  const columns = filters.view === "quadro" ? await Promise.all(
    (filters.status ? [filters.status] : allowedStatuses).map(async (status) => {
      const columnFilter = { AND: [where, ticketStatusFilter(user, status)] };
      const [tickets, total] = await Promise.all([
        db.ticket.findMany({
          where: columnFilter, orderBy: [{ slaDeadline: "asc" }, { id: "asc" }], take: columnSize,
          select: {
            ...ticketSummary, assignedProviderId: true, requesterId: true, responsibility: true,
            quotes: { where: { providerId: user.id, status: "PENDENTE" }, select: { id: true } },
          },
        }),
        db.ticket.count({ where: columnFilter }),
      ]);
      return { status, total, listHref: listUrl(status), tickets: (await hydrateTickets(tickets)).map(({ assignedProviderId, requesterId, responsibility, quotes, ...ticket }) => ({
        ...ticket,
        prerequisite: !managementRoles.includes(user.role) ? null
          : ticket.status === "NOVO_CHAMADO" && !responsibility ? "Definir responsabilidade"
          : ticket.status === "APROVADO_AGENDAMENTO" && (!ticket.scheduledStartAt || !ticket.scheduledEndAt || !assignedProviderId) ? "Conferir agendamento" : null,
        boardStatus: user.role === "PRESTADOR" && ticket.status === "EM_COTACAO" && quotes.length ? "AGUARDANDO_APROVACAO" : status,
        destinations: transitionChoices(user, { status: ticket.status, assignedProviderId, requesterId }),
      })) };
    }),
  ) : null;

  const total = columns ? columns.reduce((sum, column) => sum + column.total, 0) : await db.ticket.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(filters.page, pages);
  const tickets = columns ? [] : await hydrateTickets(await db.ticket.findMany({
    where, select: ticketSummary, orderBy: filters.fila ? [{ slaDeadline: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize,
  }));

  return (
    <OperationShell user={user} section={filters.view}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Ordens de serviço</h1>
          <p className="mt-2 text-sm text-muted-foreground">{user.role === "PRESTADOR"
            ? "Veja seus convites para cotações abertas e as ordens atribuídas à sua conta."
            : internal ? "Acompanhe a demanda da imobiliária ou veja as solicitações que você abriu."
            : "Consulte e acompanhe as ocorrências de manutenção."}</p>
        </div>
        {internal && <div className="flex flex-wrap items-center gap-2">
          {user.role === "ADMIN" && <Link href="/ordens/lixeira" className={buttonVariants({ variant: "outline" })}><Trash2 />Lixeira</Link>}
          <NewTicketLink />
        </div>}
      </header>
      {internal && <nav aria-label="Solicitações da equipe" className="mb-4 flex w-fit max-w-full flex-wrap gap-1 rounded-lg border bg-card p-1">
        {(["todas", "minhas"] as const).map((scope) => {
          const selected = scope === (filters.escopo ?? "todas");
          return <Link key={scope} href={filterUrl(filters.view, 1, scope)} aria-current={selected ? "page" : undefined}
            className={buttonVariants({ size: "sm", variant: selected ? "secondary" : "ghost", className: "text-xs sm:text-sm" })}>
            {scope === "todas" ? "Todas as solicitações" : "Minhas solicitações"}
          </Link>;
        })}
      </nav>}
      {internal && <nav aria-label="Filas de trabalho" className="mb-4 flex flex-wrap items-center gap-2 text-xs font-medium">
        {Object.entries(queues).map(([key,label]) => {
          const params = new URLSearchParams(filterUrl(filters.view).split("?")[1]);
          params.delete("status");
          if (filters.fila === key) params.delete("fila");
          else params.set("fila", key);
          return <Link key={key} aria-current={filters.fila === key ? "page" : undefined} href={"/ordens?" + params}
            className="rounded-full border bg-card px-3 py-2 hover:border-primary aria-[current]:bg-primary aria-[current]:text-primary-foreground">{label}</Link>;
        })}
      </nav>}
      {filters.contato && <p className="mb-3 text-sm font-semibold">{contact?.kind === "PROPRIETARIO" ? "Proprietário" : "Inquilino"} · {contact?.name ?? "Contato indisponível"}</p>}
      {filters.dia && <p className="mb-3 text-sm font-semibold">Registradas em {shortDate.format(parseSaoPauloDate(filters.dia)!)} · {filters.dia.slice(0,4)}</p>}
      <section aria-label="Filtros" className="mb-5 rounded-xl border bg-card p-4 shadow-xs">
        <form key={filterUrl(filters.view)} action="/ordens" className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(10rem,1.8fr)_repeat(3,minmax(0,1fr))_auto]">
          {filters.contato && <input type="hidden" name="contato" value={filters.contato} />}
          {filters.dia && <input type="hidden" name="dia" value={filters.dia} />}
          {filters.fila && <input type="hidden" name="fila" value={filters.fila} />}
          {filters.view === "quadro" && <input type="hidden" name="view" value="quadro" />}
          {filters.escopo && <input type="hidden" name="escopo" value={filters.escopo} />}
          <label className="grid gap-1.5 text-sm font-medium">
            Buscar
            <span className="relative">
              <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" aria-hidden="true" />
              <Input name="q" defaultValue={filters.q} maxLength={120} placeholder="Protocolo, imóvel ou descrição" className="h-10 pl-9 text-base sm:text-sm" />
            </span>
          </label>
          {filterControls.map(({ name, label, options }) => {
            const visibleOptions = name === "status" && user.role === "PRESTADOR"
              ? Object.fromEntries(providerKanbanStatuses.map((status) => [status, statuses[status]]))
              : options;
            return (
            <div key={name} className="grid gap-1.5 text-sm font-medium">
              <label htmlFor={`filtro-${name}`}>{label}</label>
              <select id={`filtro-${name}`} name={name} defaultValue={filters[name] ?? ""} className="h-10 min-w-0 rounded-md border bg-card px-2 text-base focus-visible:outline-ring sm:text-sm">
                <option value="">Todos</option>
                {Object.entries(visibleOptions).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </div>
          );})}
          <div className="flex gap-2">
            <Button type="submit" className="h-10">Filtrar</Button>
            <Link href={filters.view === "quadro" ? "/ordens?view=quadro" : "/ordens"} className={buttonVariants({ variant: "ghost", className: "h-10" })}>Limpar</Link>
          </div>
        </form>
      </section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{total} {total === 1 ? "ordem encontrada" : "ordens encontradas"}</p>
        <nav aria-label="Modo de visualização" className="flex gap-1 rounded-lg border bg-card p-1">
          <Link href={filterUrl("lista")} aria-current={filters.view === "lista" ? "page" : undefined} className={buttonVariants({ variant: filters.view === "lista" ? "secondary" : "ghost", size: "sm" })}>
            <List aria-hidden="true" /> Lista
          </Link>
          <Link href={filterUrl("quadro")} aria-current={filters.view === "quadro" ? "page" : undefined} className={buttonVariants({ variant: filters.view === "quadro" ? "secondary" : "ghost", size: "sm" })}>
            <Columns3 aria-hidden="true" /> Kanban
          </Link>
        </nav>
      </div>
      {columns ? <Kanban columns={columns} now={now} /> : (
        <section aria-label="Ordens encontradas" className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <TicketTable tickets={tickets} now={now} />
          {pages > 1 && <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-sm">
            <p>Página {page} de {pages}</p>
            <div className="flex gap-2">
              {page > 1 && <Link href={filterUrl("lista", page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Anterior</Link>}
              {page < pages && <Link href={filterUrl("lista", page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Próxima</Link>}
            </div>
          </nav>}
        </section>
      )}
    </OperationShell>
  );
}
