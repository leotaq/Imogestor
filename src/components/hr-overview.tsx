import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { OperationShell } from "./operation-shell";
import { PropertyCode } from "./property-code";
import { PropertyMap } from "./property-map";
import { getDatabase } from "@/lib/db";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import {
  statuses,
  categories,
  saoPauloDateInput,
  dateTime,
} from "@/lib/tickets";
import { protocol, stages, fmt, type Stage } from "@/lib/contracts";
import { inspectionStatuses, inspectionTypes } from "@/lib/inspections";
import type { Actor } from "@/lib/ticket-policy";
const sections = {
  dashboard: "Visão geral",
  indicadores: "Indicadores",
  avisos: "Notificações",
  lista: "Manutenções",
  contratos: "Contratos",
  imoveis: "Ficha do imóvel",
};
const card = "rounded-xl border bg-card p-5 shadow-sm";
export async function HrOverview({
  user,
  section,
  id,
}: {
  user: Actor;
  section: keyof typeof sections;
  id?: string;
}) {
  if (
    user.role !== "RH" ||
    (id && section !== "lista" && !z.uuid().safeParse(id).success)
  )
    notFound();
  const db = getDatabase(),
    now = new Date(),
    today = saoPauloDateInput(now);
  const propertyId = section === "imoveis" ? id : undefined;
  // Select operational fields only. Free text, files, quotes and payment relations stay out of this view.
  const [orders, contracts, visits] = await Promise.all([
    section === "contratos"
      ? []
      : db.ticket.findMany({
          where: {
            deletedAt: null,
            sourcePropertyId: propertyId,
            id: section === "lista" ? id : undefined,
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            protocol: true,
            category: true,
            status: true,
            slaDeadline: true,
            scheduledStartAt: true,
            sourcePropertyId: true,
            assignment: { select: { manager: { select: { name: true } } } },
            assignedProvider: { select: { name: true } },
          },
        }),
    section === "lista"
      ? []
      : db.contractTask.findMany({
          where: { propertyId, id: section === "contratos" ? id : undefined },
          orderBy: { delivery: "desc" },
          select: {
            id: true,
            propertyId: true,
            createdAt: true,
            number: true,
            stage: true,
            delivery: true,
            managerId: true,
          },
        }),
    ["lista", "contratos"].includes(section)
      ? []
      : db.inspection.findMany({
          where: { propertyId },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            propertyId: true,
            protocol: true,
            type: true,
            status: true,
            scheduledStart: true,
            desiredBy: true,
            inspector: { select: { name: true } },
          },
        }),
  ]);
  const ids = [
    ...orders.flatMap((o) => (o.sourcePropertyId ? [o.sourcePropertyId] : [])),
    ...contracts.map((c) => c.propertyId),
    ...visits.map((v) => v.propertyId),
    ...(propertyId ? [propertyId] : []),
  ];
  const props = new Map(
    (await getNovabaseProperties([...new Set(ids)])).map((p) => [p.id, p]),
  );
  const managers = new Map(
    (
      await db.user.findMany({
        where: {
          id: {
            in: contracts.flatMap((c) => (c.managerId ? [c.managerId] : [])),
          },
        },
        select: { id: true, name: true },
      })
    ).map((m) => [m.id, m.name]),
  );
  const rows = [
    ...orders.map((o) => ({
      href: "/ordens/" + o.id,
      key: o.protocol,
      property: o.sourcePropertyId,
      title: categories[o.category],
      status:
        o.status === "CONCLUIDO_VALIDACAO"
          ? "Serviço concluído"
          : statuses[o.status],
      person: [o.assignment?.manager.name, o.assignedProvider?.name]
        .filter(Boolean)
        .join(" · "),
      due: dateTime.format(o.scheduledStartAt || o.slaDeadline),
      late: o.slaDeadline < now,
      closed: ["FINALIZADO", "CANCELADO", "CONCLUIDO_VALIDACAO"].includes(
        o.status,
      ),
    })),
    ...contracts.map((c) => ({
      href: "/contratos/" + c.id,
      key: protocol(c),
      property: c.propertyId,
      title: "Contrato",
      status: stages[c.stage as Stage],
      person: managers.get(c.managerId || ""),
      due: fmt(c.delivery),
      late: c.delivery < today,
      closed: ["done", "canceled"].includes(c.stage),
    })),
    ...visits.map((v) => ({
      href: "/vistorias/" + v.id,
      key: v.protocol,
      property: v.propertyId,
      title: inspectionTypes[v.type],
      status: inspectionStatuses[v.status],
      person: v.inspector?.name,
      due: v.scheduledStart
        ? dateTime.format(v.scheduledStart)
        : v.desiredBy
          ? fmt(saoPauloDateInput(v.desiredBy))
          : "A definir",
      late: !!v.desiredBy && saoPauloDateInput(v.desiredBy) < today,
      closed: ["REALIZADA", "FINALIZADA", "CANCELADA"].includes(v.status),
    })),
  ];
  const prop = props.get(propertyId || rows[0]?.property || "");
  if (id && (propertyId ? !prop : !rows.length)) notFound();
  const active = rows.filter((r) => !r.closed);
  const shown =
    section === "avisos"
      ? active.filter((r) => r.late || !r.person)
      : section === "dashboard"
        ? active
        : rows;
  return (
    <OperationShell user={user} section={section}>
      <h1 className="text-3xl font-semibold tracking-tight">
        {sections[section]}
      </h1>
      <p className="my-3 text-sm text-muted-foreground">
        RH · Acompanhamento operacional
      </p>
      {id && prop && (
        <div className={card}>
          <PropertyCode code={prop.code} /> {prop.address}
        </div>
      )}
      {!id && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {[
            ["Em aberto", active.length],
            ["Em atraso", active.filter((r) => r.late).length],
            ["Sem responsável", active.filter((r) => !r.person).length],
          ].map(([k, v]) => (
            <div key={k} className={card}>
              <p className="text-sm text-muted-foreground">{k}</p>
              <strong className="text-2xl text-primary">{v}</strong>
            </div>
          ))}
        </div>
      )}
      {section === "avisos" && (
        <p className="mb-3 text-sm">
          Prazos vencidos e solicitações sem responsável
        </p>
      )}
      <div className="grid gap-3">
        {shown.map((r) => (
          <Link
            key={r.href}
            href={r.href}
            className={
              card + " grid gap-2 text-sm hover:border-primary sm:grid-cols-3"
            }
          >
            <span>
              <b>{r.key}</b> · {r.title}
              <br />
              <PropertyCode code={props.get(r.property || "")?.code} />
            </span>
            <span>
              {r.status}
              <br />
              {r.person || "A definir"}
            </span>
            <span>
              {r.due}
              {r.late && !r.closed && (
                <b className="block text-red-700">Em atraso</b>
              )}
            </span>
          </Link>
        ))}
        {!shown.length && (
          <p className={card}>Nenhum registro nesta seleção.</p>
        )}
      </div>
      {id && prop && <PropertyMap property={prop} />}
    </OperationShell>
  );
}
