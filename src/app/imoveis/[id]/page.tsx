import {HrOverview} from "@/components/hr-overview";
import { executives } from "@/lib/roles";
import { PropertyMap } from "@/components/property-map";
import { PropertyCode } from "@/components/property-code";
import {fmt,protocol,stages,type Stage} from "@/lib/contracts";
import { PropertyHistory } from "@/components/property-history";
import { warrantyEnd } from "@/lib/warranty";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { icons } from "@/components/inspections/icons";
import { ArrowLeft, House, ClipboardList, ShieldCheck, Wallet, Wrench, Plus, ChevronRight } from "lucide-react";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { TicketTable } from "@/components/ticket-display";
import { buttonVariants } from "@/components/ui/button";
import { requireOverview } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { inspectionTypes } from "@/lib/inspections";
import { accountIdentity, getAccountNames, getNovabaseProperties } from "@/lib/novabase-catalog";
import { currentTicketTime, hydrateTickets, ticketSummary } from "@/lib/ticket-queries";
import { currency, dateTime, propertyAddress } from "@/lib/tickets";
import { PropertyFormSection } from "@/components/property-editor";

export const metadata: Metadata = { title: "Ficha do imóvel" };
const pageSize = 20;

export default async function PropertyPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ visitas?:string; historico?:string; page?: string }>;
}) {
  const user = await requireOverview(managementRoles);
  if(user.role==="RH")return <HrOverview user={user} section="imoveis" id={(await params).id}/>;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [property] = await getNovabaseProperties([id.data]);
  if (!property) notFound();

  const db = getDatabase();
  const contracts=[...executives,"GESTOR"].includes(user.role)?await db.contractTask.findMany({where:{propertyId:property.id},orderBy:{delivery:"desc"}}):null;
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
  const visitPage = z.coerce.number().int().min(1).max(100000).catch(1).parse((await searchParams).visitas);
  const events = await db.inspectionEvent.findMany({
    where: { inspection: { propertyId: property.id } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (visitPage - 1) * pageSize, take: pageSize + 1,
    select: { id: true, createdAt: true, action: true, note: true, actor: { select: accountIdentity },
      inspection: { select: { id: true, protocol: true, type: true } } },
  });
  const actorName = await getAccountNames(events.map(event => event.actor));
  const now = currentTicketTime();
  const warranties = eligible.flatMap((quote) => {
    const ends = warrantyEnd(quote.ticket.finalizedAt,quote.warrantyDays,now);
    return ends ? [{ ...quote, ends }] : [];
  }).sort((a, b) => a.ends.getTime() - b.ends.getTime());

  return <OperationShell user={user} section="imoveis">
    <Link href="/imoveis" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
      <ArrowLeft className="size-4" aria-hidden="true" /> Imóveis
    </Link>
    <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><House aria-hidden/></span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Ficha do imóvel · <PropertyCode code={property.code}/></h1>
          <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{propertyAddress(property.address,property.city)}</p>
        </div>
      </div>
      <Link className={buttonVariants()} href={"/vistorias/nova?imovel="+property.id}><Plus aria-hidden/>Solicitar vistoria</Link>
    </header>
    <dl className="mb-5 grid gap-3 sm:grid-cols-3">
      {[
        {label:"Ordens registradas",value:total,Icon:Wrench},
        {label:"Gasto acumulado aprovado",value:currency.format(Number(spending._sum.totalCost ?? 0)),Icon:Wallet},
        {label:"Garantias vigentes",value:warranties.length,Icon:ShieldCheck},
      ].map(({label,value,Icon})=><div key={label} className="rounded-xl border bg-card p-4 shadow-sm">
        <dt className="flex items-center gap-2 text-sm text-muted-foreground"><Icon aria-hidden className="size-4 shrink-0 text-primary"/>{label}</dt>
        <dd className="mt-2 text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{value}</dd>
      </div>)}
    </dl>
    <PropertyFormSection initial={property}/>
    <nav aria-label="Seções da ficha" className="mb-5 flex flex-wrap gap-x-5 gap-y-2 border-b pb-3 text-sm font-medium text-primary">
      {[["vistorias","Vistorias"],["historico","Histórico do imóvel"],["ordens","Ordens"],["garantias","Garantias"]].map(([id,label])=>
        <a key={id} href={"#"+id} className="hover:underline underline-offset-4">{label}</a>)}
    </nav>
    <section id="vistorias" className="mb-5 scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-secondary/60 px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold"><ClipboardList aria-hidden className="size-5 text-primary"/>Histórico de vistorias</h2>
        <Link href={"/vistorias?imovel="+property.id} className="text-sm font-medium text-primary underline underline-offset-4">Ver vistorias deste imóvel</Link>
      </div>
      {!events.length && <p className="p-5 text-sm text-muted-foreground">Sem movimentações nesta página.</p>}
      <ol className="max-h-96 divide-y overflow-y-auto">
        {events.slice(0,pageSize).map(e=>{
          const Icon=icons[e.inspection.type];
          return <li key={e.id}>
            <Link href={"/vistorias/"+e.inspection.id} className="group grid grid-cols-[auto_1fr_auto] items-center gap-3 px-5 py-4 text-sm hover:bg-secondary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary lg:grid-cols-[auto_minmax(0,1.5fr)_minmax(0,1fr)_auto]">
              <span className="grid size-10 place-items-center rounded-lg bg-secondary text-primary"><Icon aria-hidden className="size-5"/></span>
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-semibold group-hover:text-primary">{e.action}</p>
                <p className="mt-1 text-xs font-medium text-primary">{e.inspection.protocol} · {inspectionTypes[e.inspection.type]}</p>
                {e.note && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{e.note}</p>}
              </div>
              <div className="col-start-2 text-xs text-muted-foreground lg:col-start-3 lg:text-right">
                <p className="mb-1 font-medium text-foreground">{actorName(e.actor).name}</p>
                <time dateTime={e.createdAt.toISOString()} className="tabular-nums">{dateTime.format(e.createdAt)}</time>
              </div>
              <ChevronRight aria-hidden className="col-start-3 row-start-1 size-4 text-muted-foreground lg:col-start-4"/>
            </Link>
          </li>;
        })}
      </ol>
      <div className="flex gap-4 border-t p-3 text-sm text-primary underline empty:hidden">
        {visitPage>1 && <Link href={`?visitas=${visitPage-1}#vistorias`}>Mais recentes</Link>}
        {events.length>pageSize && <Link href={`?visitas=${visitPage+1}#vistorias`}>Mais antigas</Link>}
      </div>
    </section>
    {contracts&&<section className="my-5 grid gap-3 rounded-xl border bg-card p-5 text-sm shadow-sm"><div className="flex flex-wrap justify-between gap-2"><h2 className="text-lg font-semibold">Contratos · {contracts.length}</h2><Link className="font-semibold text-primary" href={"/contratos/nova?imovel="+property.id}>Solicitar contrato</Link></div>{contracts.map(c=><Link key={c.id} className="border-t pt-3 hover:text-primary" href={"/contratos/"+c.id}><b>{protocol(c)}</b> · {c.reasons.join(", ")} · {stages[c.stage as Stage]} · Entrega {fmt(c.delivered||c.delivery)}</Link>)}</section>}
    <PropertyHistory propertyId={property.id} filter={(await searchParams).historico}/>
    <section id="ordens" className="mb-5 scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-sm">
      <h2 className="flex items-center gap-2 bg-secondary/60 px-5 py-4 font-semibold"><Wrench aria-hidden className="size-5 text-primary"/>Histórico de ordens</h2>
      <TicketTable tickets={tickets} now={now} />
      {totalPages > 1 && <nav aria-label="Paginação do histórico" className="flex flex-wrap gap-2 border-t p-3">
        {page > 1 && <Link href={`?page=${page - 1}#ordens`} className={buttonVariants({ variant: "outline" })}>Anterior</Link>}
        {page < totalPages && <Link href={`?page=${page + 1}#ordens`} className={buttonVariants({ variant: "outline" })}>Próxima</Link>}
      </nav>}
    </section>
    <section id="garantias" className="scroll-mt-20 rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck aria-hidden className="size-5 text-primary"/>Garantias vigentes</h2>
      {warranties.length ? <ul className="mt-3 divide-y">
        {warranties.map((warranty) => <li key={warranty.id} className="py-3 text-sm">
          <Link href={`/ordens/${warranty.ticket.id}`} className="font-semibold text-primary hover:underline">{warranty.ticket.protocol}</Link>
          <span className="ml-2 text-muted-foreground">Até {dateTime.format(warranty.ends)}</span>
          <p className="mt-1 break-words">{warranty.description}</p>
        </li>)}
      </ul> : <p className="mt-2 text-sm text-muted-foreground">Nenhuma garantia vigente.</p>}
    </section>
    {property && <PropertyMap key={property.id} property={property}/>}
  </OperationShell>;
}
