import {HrOverview} from "@/components/hr-overview";
import { PropertyCode } from "@/components/property-code";
import { propertyCodeLabel } from "@/lib/property-code";
import Link from "next/link";
import { CalendarDays, FileText, Clock3 } from "lucide-react";
import { OperationShell } from "@/components/operation-shell";
import { requireOverview } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { contractRoles } from "@/lib/roles";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { saoPauloDateInput } from "@/lib/tickets";
import {
  configOf,
  due,
  fmt,
  protocol,
  stages,
  stepLabel,
  terminal,
  visitWarning,
  type Stage,
} from "@/lib/contracts";
import { card, Nav } from "@/components/contracts/common";
import { Cadastro } from "@/components/contracts/new";
import { Form } from "@/components/contracts/form";
export default async function Contracts({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const user = await requireOverview(contractRoles);
  if(user.role==="RH")return <HrOverview user={user} section="contratos"/>;
  const db = getDatabase(),
    { view = "lista", status = "", q = "" } = await searchParams;
  const config = view === "config" && user.role === "ADMIN",
    history = view === "historico",
    today = saoPauloDateInput(new Date());
  const cfg = configOf(
    (await db.contractSettings.findUnique({ where: { id: 1 } }))?.config,
  );
  const rows = await db.contractTask.findMany({
    where: {
      stage: status || (history ? { in: terminal } : { notIn: terminal }),
    },
    orderBy: history
      ? { updatedAt: "desc" }
      : [{ priority: "desc" }, { delivery: "asc" }],
  });
  const props = new Map(
    (
      await getNovabaseProperties([...new Set(rows.map((r) => r.propertyId))])
    ).map((p) => [p.id, p]),
  );
  const visits = new Map(
    (
      await db.inspection.findMany({
        where: {
          id: {
            in: rows.flatMap((r) => (r.inspectionId ? [r.inspectionId] : [])),
          },
        },
        select: { id: true, status: true, scheduledStart: true },
      })
    ).map((v) => [v.id, v]),
  );
  const names = new Map(
    (
      await db.user.findMany({
        where: {
          id: {
            in: rows.flatMap((r) => [
              r.requesterId,
              r.managerId || r.requesterId,
            ]),
          },
        },
        select: { id: true, name: true },
      })
    ).map((u) => [u.id, u.name]),
  );
  const items = rows
    .map((r) => {
      const p = props.get(r.propertyId),
        address = p?.address ?? "Imóvel indisponível",
        code = p?.code,
        label = [...r.reasons, ...r.subtypes, r.other]
          .filter(Boolean)
          .join(" · ");
      const warning = visitWarning(r, visits.get(r.inspectionId || ""), today),
        late = !terminal.includes(r.stage) && due(r) < today;
      const notice =
        warning || late || due(r) === today || r.stage === "waiting";
      return { r, code, address, label, warning, late, notice };
    })
    .filter((x) =>
      [
        propertyCodeLabel(x.code),
        x.address,
        x.label,
        protocol(x.r),
        names.get(x.r.requesterId),
        names.get(x.r.managerId || ""),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
    );
  const alerts = items.filter((x) => x.notice && !terminal.includes(x.r.stage)),
    visible = view === "avisos" ? alerts : items;
  function tile(
    { r, code, address, label, warning, late }: (typeof items)[number],
    compact = false,
  ) {
    return (
      <Link
        key={r.id}
        href={"/contratos/" + r.id}
        className={
          card +
          " hover:border-primary " +
          (compact ? "" : " md:grid-cols-[1.6fr_1fr_1fr] md:items-center")
        }
      >
        <div className="grid gap-1">
          <span className="flex items-center gap-2 text-xs font-semibold text-primary">
            <FileText size={16} />
            {protocol(r)} {r.priority && " · Alta"}
          </span>
          <strong><PropertyCode code={code}/> {address}</strong>
          <span className="text-muted-foreground">{label}</span>
        </div>
        <div>
          <span className="inline-block rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">
            {stages[r.stage as Stage]}
          </span>
          <p className="mt-2 text-xs">
            Responsável · {names.get(r.managerId || "") || "A definir"}
          </p>
          <p className="text-xs text-muted-foreground">
            Solicitou · {names.get(r.requesterId)}
          </p>
        </div>
        <div className="grid gap-1">
          <strong className="flex items-center gap-2">
            <CalendarDays size={16} />
            Entrega {fmt(r.delivered || r.delivery)}
          </strong>
          {!terminal.includes(r.stage) && (
            <span
              className={late ? "text-destructive" : "text-muted-foreground"}
            >
              {stepLabel(r)} · {fmt(due(r))}
              {late && " · Em atraso"}
            </span>
          )}
          {warning && (
            <span className="text-xs font-medium text-amber-700">
              {warning} {fmt(r.visitDue)}
            </span>
          )}
        </div>
      </Link>
    );
  }
  const agenda = items
    .flatMap((x) =>
      [
        ...(["later", "linked"].includes(x.r.visitPlan)
          ? [["Vistoria", x.r.visitDue]]
          : []),
        ["Confecção", x.r.draftDue],
        ["Conferência", x.r.reviewDue],
        ["Assinatura e entrega", x.r.delivery],
      ].map(([name, day]) => ({ x, name, day })),
    )
    .sort((a, b) => a.day.localeCompare(b.day));
  return (
    <OperationShell user={user} section="contratos">
      <h1 className="text-3xl font-semibold tracking-tight">Contratos</h1>
      <p className="mt-2 mb-5 text-sm text-muted-foreground">
        Acompanhe a confecção, as vistorias de ocupação e as entregas.
      </p>
      <Nav active={view} role={user.role} count={alerts.length} />
      {config ? (
        <section className={card}>
          <h2 className="text-lg font-semibold">Antecedência em dias úteis</h2>
          <Form intent="config" label="Salvar regras">
            <div className="grid gap-4 sm:grid-cols-3">
              {(["visit", "draft", "review"] as const).map((k, i) => (
                <label key={k}>
                  {["Vistoria", "Confecção", "Conferência"][i]}
                  <input
                    type="number"
                    min={0}
                    max={90}
                    name={k}
                    required
                    defaultValue={cfg[k]}
                  />
                </label>
              ))}
            </div>
            Um item por linha. As regras valem para novos pedidos e prazos
            recalculados.
            {(["holidays", "extras", "amendments"] as const).map((k, i) => (
              <label key={k}>
                {
                  [
                    "Feriados (AAAA-MM-DD)",
                    "Motivos adicionais",
                    "Tipos de aditivo adicionais",
                  ][i]
                }
                <textarea name={k} defaultValue={cfg[k].join("\n")} />
              </label>
            ))}
          </Form>
        </section>
      ) : (
        <div className="grid min-w-0 gap-4">
          <form action="/contratos" className="flex flex-wrap gap-2 text-sm">
            <input type="hidden" name="view" value={view} />
            <input
              className="min-w-36 flex-1 rounded-md border bg-card p-2"
              name="q"
              aria-label="Pesquisar contratos"
              placeholder="Protocolo, COD, endereço, motivo ou pessoa"
              defaultValue={q}
            />
            <select
              aria-label="Situação"
              name="status"
              defaultValue={status}
              className="rounded-md border bg-card p-2"
            >
              <option value="">{history ? "Encerrados" : "Em aberto"}</option>
              {Object.entries(stages)
                .filter(([k]) => terminal.includes(k) === history)
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
            <button className="rounded-md border bg-card px-5 font-semibold text-primary">
              Filtrar
            </button>
          </form>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock3 size={16} />
            {view === "avisos"
              ? "Lembretes diários · " + fmt(today) + " · "
              : ""}
            {visible.length} pedido(s) · {visible.filter((x) => x.late).length}{" "}
            em atraso
          </p>
          {!visible.length ? (
            <div className={card}>Nenhum pedido nesta seleção.</div>
          ) : view === "quadro" ? (
            <div className="flex min-w-0 gap-3 overflow-x-auto pb-4">
              {Object.entries(stages)
                .filter(([k]) => !terminal.includes(k))
                .map(([k, v]) => (
                  <section
                    key={k}
                    className="grid w-72 shrink-0 content-start gap-3 rounded-xl bg-secondary/60 p-3"
                  >
                    <strong className="text-sm">
                      {v} · {items.filter((x) => x.r.stage === k).length}
                    </strong>
                    {items
                      .filter((x) => x.r.stage === k)
                      .map((x) => tile(x, true))}
                  </section>
                ))}
            </div>
          ) : view === "agenda" ? (
            agenda.map(({ x, name, day }, i) => (
              <div key={x.r.id + name}>
                {agenda[i - 1]?.day !== day && (
                  <h2 className="mb-2 text-sm font-semibold text-primary">
                    {fmt(day)}
                  </h2>
                )}
                <Link
                  href={"/contratos/" + x.r.id}
                  className="grid gap-2 rounded-xl border bg-card p-4 text-sm shadow-sm hover:border-primary sm:grid-cols-[1fr_2fr_1fr]"
                >
                  <b>{name}</b>
                  <span><PropertyCode code={x.code}/> {x.address}</span>
                  <span>
                    {protocol(x.r)} · {stages[x.r.stage as Stage]}
                  </span>
                </Link>
              </div>
            ))
          ) : (
            visible.map((x) => tile(x))
          )}
          {user.role === "GESTOR_CONTRATOS" && <Cadastro />}
        </div>
      )}
    </OperationShell>
  );
}
