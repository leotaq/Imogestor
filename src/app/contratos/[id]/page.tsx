import {HrOverview} from "@/components/hr-overview";
import { isExecutive } from "@/lib/roles";
import { PropertyCode } from "@/components/property-code";
import { propertyCodeLabel } from "@/lib/property-code";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { requireOverview } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { contractRoles, roleScope } from "@/lib/roles";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { saoPauloDateInput, dateTime } from "@/lib/tickets";
import {
  availableActions,
  isRequester,
  fmt,
  protocol,
  stages,
  transitions,
  terminal,
  visitWarning,
  visitLabels,
  type Stage,
} from "@/lib/contracts";
import { inspectionPeople } from "@/lib/inspection-queries";
import { card, fields, Files, Nav } from "@/components/contracts/common";
import { Form } from "@/components/contracts/form";
import { visitOptions } from "../actions";
export default async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireOverview(contractRoles);
  if(user.role==="RH")return <HrOverview user={user} section="contratos" id={(await params).id}/>;
  const db = getDatabase(),
    { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const r = await db.contractTask.findUnique({
    where: { id },
    include: {
      events: { orderBy: { createdAt: "desc" } },
      files: { select: { id: true, name: true } },
    },
  });
  if (!r) notFound();
  const admin = isExecutive(user.role),
    manage = user.role !== "GESTOR_CONTRATOS",
    requester = isRequester(r, user),
    open = !terminal.includes(r.stage),
    today = saoPauloDateInput(new Date());
  const [p] = await getNovabaseProperties([r.propertyId]),
    v = r.inspectionId
      ? await db.inspection.findUnique({ where: { id: r.inspectionId } })
      : null;
  const warning = visitWarning(r, v ?? undefined, today),
    link = manage && r.stage !== "canceled" && (!v || v.status === "CANCELADA");
  const persons = await db.user.findMany({
    where: {
      id: {
        in: [
          r.requesterId,
          r.managerId || r.requesterId,
          ...r.events.map((e) => e.actorId),
        ],
      },
    },
    select: { id: true, name: true },
  });
  const name = (id: string | null) =>
    persons.find((x) => x.id === id)?.name || "A definir";
  const row = { id, revision: r.revision },
    details = r.details as Record<string, string>;
  const actions: [string, string][] = availableActions(r, user).map((k) => [
    k,
    transitions[k][2],
  ]);
  if (open && (requester || user.id === r.managerId))
    actions.push(["comment", "Registrar observação ou anexo"]);
  if (link && open) actions.push(["visit", "Solicitar vistoria"]);
  if (link) actions.push(["link", "Vincular vistoria existente"]);
  if (open && requester && !v && r.visitPlan !== "waived")
    actions.push(["waive", "Dispensar vistoria"]);
  if (open && requester) actions.push(["date", "Alterar prazo"]);
  if (open && admin) actions.push(["assign", "Definir responsável"]);
  if (open && requester) actions.push(["cancel", "Cancelar solicitação"]);
  const managers = admin
    ? await db.user.findMany({
        where: { active: true, ...roleScope(["GESTOR_CONTRATOS"]) },
        select: { id: true, name: true },
      })
    : [];
  const visits = link ? await visitOptions(r.propertyId) : [],
    inspectors = link && open ? await inspectionPeople() : [];
  const heading = "font-semibold text-base";
  return (
    <OperationShell user={user} section="contratos">
      <h1 className="mb-4 text-3xl font-semibold tracking-tight">
        {protocol(r)}
      </h1>
      <Nav role={user.role} />
      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid min-w-0 gap-4">
          <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={heading}>
                {[...r.reasons, ...r.subtypes, r.other]
                  .filter(Boolean)
                  .join(" · ")}
              </h2>
              <strong className="rounded-full bg-secondary px-3 py-1 text-primary">
                {stages[r.stage as Stage]}
                {r.priority && " · Alta"}
              </strong>
            </div>
            <div className="rounded-lg bg-secondary p-3">
              <PropertyCode code={p?.code}/> · {p?.address}{" "}
              {manage && (
                <Link
                  className="text-primary underline"
                  href={"/imoveis/" + r.propertyId}
                >
                  Ficha do imóvel
                </Link>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["Solicitante", name(r.requesterId)],
                ["Responsável", name(r.managerId)],
                ...Object.entries(fields).map(([k, label]) => [
                  label,
                  k === "start" && details[k] ? fmt(details[k]) : details[k],
                ]),
              ]
                .filter(([, x]) => x)
                .map(([k, x]) => (
                  <div key={k} className="whitespace-pre-wrap">
                    <p className="text-xs text-muted-foreground">{k}</p>
                    {x}
                  </div>
                ))}
            </div>
            {r.files.map((f) => (
              <a
                key={f.id}
                className="text-primary underline"
                href={"/api/contratos/" + f.id}
              >
                {f.name}
              </a>
            ))}
          </section>
          <section className={card}>
            <h2 className={heading}>
              Vistoria de ocupação · {visitLabels[r.visitPlan]}
            </h2>
            Data limite · {fmt(r.visitDue)}
            {r.waiver && <p>Dispensa registrada · {r.waiver}</p>}
            {v && (
              <p>
                {manage ? (
                  <Link
                    className="text-primary underline"
                    href={"/vistorias/" + v.id}
                  >
                    {v.protocol}
                  </Link>
                ) : (
                  v.protocol
                )}{" "}
                · {v.status}{" "}
                {v.scheduledStart && dateTime.format(v.scheduledStart)}
              </p>
            )}
            {warning && <strong className="text-amber-700">{warning}</strong>}
          </section>
          <section className={card}>
            <h2 className={heading}>Histórico</h2>
            {r.events.map((e) => (
              <div key={e.id} className="border-l-2 border-primary pl-3">
                <b>{e.title}</b>
                <p className="whitespace-pre-wrap">{e.note}</p>
                <small className="text-muted-foreground">
                  {name(e.actorId)} · {dateTime.format(e.createdAt)}
                </small>
              </div>
            ))}
          </section>
        </div>
        <div className="grid min-w-0 gap-4">
          <section className={card}>
            <h2 className={heading}>Cronograma</h2>
            {[
              ["Confecção", r.draftDue],
              ["Conferência", r.reviewDue],
              ["Assinatura e entrega prevista", r.delivery],
              ["Assinado em", r.signed],
              ["Entregue em", r.delivered],
            ].map(
              ([label, d]) =>
                d && (
                  <div className="flex justify-between gap-2" key={label}>
                    {label}
                    <strong>{fmt(d)}</strong>
                  </div>
                ),
            )}
          </section>
          {!!actions.length && (
            <section className={card} key={r.revision}>
              <h2 className={heading}>Ações</h2>
              {actions.map(([key, label]) => (
                <details className="border-t pt-3" key={key}>
                  <summary
                    className={
                      "mb-2 cursor-pointer font-medium " +
                      (key === "cancel" ? "text-destructive" : "text-primary")
                    }
                  >
                    {label}
                  </summary>
                  <Form intent={key} label={label} row={row}>
                    {key === "date" && (
                      <label>
                        Nova entrega · recalcula prazos sem mover a vistoria
                        <input
                          type="date"
                          name="delivery"
                          min={today}
                          required
                        />
                      </label>
                    )}
                    {key === "finish" && (
                      <>
                        <label>
                          Assinatura realizada
                          <input
                            type="date"
                            name="signed"
                            max={today}
                            required
                          />
                        </label>
                        <label>
                          Entrega realizada
                          <input
                            type="date"
                            name="delivered"
                            max={today}
                            required
                          />
                        </label>
                      </>
                    )}
                    {key === "assign" && (
                      <select aria-label="Gestor" name="managerId" required>
                        <option value="">Selecione</option>
                        {managers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {key === "link" && (
                      <select
                        aria-label="Vistoria"
                        name="inspectionId"
                        required
                      >
                        <option value="">
                          {visits.length ? "Selecione" : "Nenhuma disponível"}
                        </option>
                        {visits.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.protocol} · {m.status}
                          </option>
                        ))}
                      </select>
                    )}
                    {key === "visit" && (
                      <select aria-label="Vistoriador" name="inspectorId">
                        <option value="">A definir</option>
                        {inspectors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {[
                      "date",
                      "ask",
                      "answer",
                      "comment",
                      "waive",
                      "assign",
                      "cancel",
                      "correct",
                    ].includes(key) && (
                      <label>
                        Motivo ou resposta
                        <textarea name="note" minLength={3} required />
                      </label>
                    )}
                    {["answer", "comment", "submit"].includes(key) && <Files />}
                  </Form>
                </details>
              ))}
            </section>
          )}
          {admin && (
            <details className={card}>
              <summary className="cursor-pointer font-semibold text-primary">
                WhatsApp · mensagem manual
              </summary>
              <textarea
                aria-label="Mensagem para copiar"
                readOnly
                rows={5}
                defaultValue={
                  "Olá! O pedido " +
                  protocol(r) +
                  " do imóvel " +
                  propertyCodeLabel(p?.code) +
                  " está na etapa " +
                  stages[r.stage as Stage] +
                  ". Entrega prevista para " +
                  fmt(r.delivery) +
                  ". " +
                  warning
                }
              />
              <small>
                Copie o texto e confira o destinatário no WhatsApp. Nenhum envio
                automático.
              </small>
            </details>
          )}
        </div>
      </div>
    </OperationShell>
  );
}
