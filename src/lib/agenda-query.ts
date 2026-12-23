import { getDatabase } from "./db";
import { inspectionScope } from "./inspection-queries";
import { ticketScope, type Actor } from "./ticket-policy";
import { contractRoles, inspectionRoles, internalRoles } from "./roles";
import {
  getAccountNames,
  accountIdentity,
  getNovabaseProperties,
} from "./novabase-catalog";
import {
  categories,
  statuses,
  parseSaoPauloDate,
  saoPauloDateInput as day,
} from "./tickets";
import { inspectionTypes, inspectionStatuses } from "./inspections";
import { protocol, stages, type Stage } from "./contracts";
import { visitEnd } from "./visits";
import { addDays } from "./inspection-calendar";
import { entryState, type Range, type Entry, type Staff } from "./agenda";

const clock = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Sao_Paulo",
});
export async function agendaEntries(user: Actor, range: Range, now: Date) {
  const db = getDatabase(),
    today = day(now),
    bounds = {
      gte: parseSaoPauloDate(range.start)!,
      lt: parseSaoPauloDate(range.end)!,
    };
  const dates = { gte: range.start, lt: range.end };
  const [visits, orders, contracts] = await Promise.all([
    inspectionRoles.includes(user.role)
      ? db.inspection.findMany({
          where: {
            AND: [
              inspectionScope(user),
              {
                status: { not: "CANCELADA" },
                OR: [
                  { scheduledStart: bounds },
                  { scheduledStart: null, desiredBy: bounds },
                ],
              },
            ],
          },
          select: {
            id: true,
            protocol: true,
            propertyId: true,
            type: true,
            status: true,
            requesterId: true,
            inspectorId: true,
            scheduledStart: true,
            scheduledEnd: true,
            desiredBy: true,
          },
        })
      : [],
    (user.role==="RH" || internalRoles.includes(user.role))
      ? db.ticket.findMany({
          where: {
            AND: [
              user.role==="RH"?{deletedAt:null}:ticketScope(user),
              {
                status: { not: "CANCELADO" },
                OR: [
                  { scheduledStartAt: bounds },
                  {
                    scheduledEndAt: { gte: bounds.gte },
                    scheduledStartAt: { lt: bounds.gte },
                  },
                  { scheduledAt: bounds },
                  { slaDeadline: bounds },
                  { ownerRepair: { deadline: bounds } },
                ],
              },
            ],
          },
          select: {
            id: true,
            protocol: true,
            sourcePropertyId: true,
            property: {
              select: {
                code: true,
                address: true,
                neighborhood: true,
                city: true,
              },
            },
            category: true,
            status: true,
            requesterId: true,
            assignedProviderId: true,
            assignment: { select: { managerId: true } },
            scheduledAt: true,
            scheduledStartAt: true,
            scheduledEndAt: true,
            slaDeadline: true,
            ownerRepair: { select: { phase: true, deadline: true } },
          },
        })
      : [],
    (user.role==="RH" || contractRoles.includes(user.role))
      ? db.contractTask.findMany({
          where: {
            stage: { not: "canceled" },
            OR: [
              { delivery: dates },
              { draftDue: dates },
              { reviewDue: dates },
              { visitDue: dates },
              { delivered: dates },
            ],
          },
          select: {
            id: true,
            number: true,
            createdAt: true,
            propertyId: true,
            requesterId: true,
            managerId: true,
            stage: true,
            draftDue: true,
            reviewDue: true,
            delivery: true,
            delivered: true,
            visitDue: true,
            visitPlan: true,
            inspectionId: true,
          },
        })
      : [],
  ]);
  const ids = [
    ...visits.map((v) => v.propertyId),
    ...contracts.map((c) => c.propertyId),
    ...orders.flatMap((o) => (o.sourcePropertyId ? [o.sourcePropertyId] : [])),
  ];
  const staffIds = [
    ...visits.flatMap((v) => [v.requesterId, v.inspectorId]),
    ...contracts.flatMap((c) => [c.requesterId, c.managerId]),
    ...orders.flatMap((o) => [o.assignment?.managerId, o.assignedProviderId]),
  ].filter((s): s is string => !!s);
  const [properties, accounts, linked] = await Promise.all([
    getNovabaseProperties([...new Set(ids)]),
    db.user.findMany({
      where: { id: { in: [...new Set(staffIds)] } },
      select: { id: true, ...accountIdentity },
    }),
    db.inspection.findMany({
      where: {
        id: {
          in: contracts.flatMap((c) =>
            c.inspectionId ? [c.inspectionId] : [],
          ),
        },
      },
      select: { id: true, status: true },
    }),
  ]);
  const nameOf = await getAccountNames(accounts);
  const names = new Map(accounts.map((u) => [u.id, nameOf(u).name]));
  const catalog = new Map(
    properties.map(
      ({ id, code, address, street, number, neighborhood, city }) => [
        id,
        { code, address, street, number, neighborhood, city },
      ],
    ),
  );
  const missing = {
    code: "",
    address: "",
    street: null,
    number: null,
    neighborhood: null,
    city: null,
  };
  function staff(roles: Partial<Record<Staff, string | null | undefined>>) {
    const people: Entry["people"] = {};
    for (const role of Object.keys(roles) as Staff[]) {
      const id = roles[role];
      if (id) people[role] = { id, name: names.get(id) || "Indisponível" };
    }
    return { people, mine: Object.values(roles).includes(user.id) };
  }
  const entries: Entry[] = [];
  type Base = Omit<Entry, "day" | "time" | "title" | "state">;
  function put(
    base: Base,
    title: string,
    date: string,
    done: boolean,
    time = "",
    end?: Date | null,
  ) {
    if (date >= range.start && date < range.end)
      entries.push({
        ...base,
        title,
        day: date,
        time,
        state: entryState(done, date, today, end, now),
      });
  }
  const limits = new Set(contracts.map((c) => c.inspectionId));
  // A revised contract deadline can move out of this window. Ignore the old desired date.
  if ((user.role==="RH" || contractRoles.includes(user.role))) {
    const candidates = visits
      .filter((v) => v.desiredBy && !limits.has(v.id))
      .map((v) => v.id);
    if (candidates.length) {
      const otherLinks = await db.contractTask.findMany({
        where: { inspectionId: { in: candidates }, stage: { not: "canceled" } },
        select: { inspectionId: true },
      });
      for (const link of otherLinks) limits.add(link.inspectionId);
    }
  }
  for (const v of visits) {
    const base: Base = {
      service: "vistoria",
      href: "/vistorias/" + v.id,
      protocol: v.protocol,
      property: catalog.get(v.propertyId) ?? missing,
      status: inspectionStatuses[v.status],
      ...staff({ gestor: v.requesterId, inspector: v.inspectorId }),
    };
    const done = ["REALIZADA", "FINALIZADA"].includes(v.status);
    if (v.scheduledStart)
      put(
        base,
        inspectionTypes[v.type],
        day(v.scheduledStart),
        done,
        clock.format(v.scheduledStart) +
          (v.scheduledEnd ? " – " + clock.format(v.scheduledEnd) : ""),
        v.scheduledEnd,
      );
    else if (v.desiredBy && !limits.has(v.id) && !done)
      put(base, "Prazo · " + inspectionTypes[v.type], day(v.desiredBy), false);
  }
  for (const o of orders) {
    const property = o.property
      ? { ...missing, ...o.property }
      : (catalog.get(o.sourcePropertyId || "") ?? missing);
    const base: Base = {
      service: "ordem",
      href: "/ordens/" + o.id,
      protocol: o.protocol,
      property,
      status: statuses[o.status],
      ...staff({
        gestor: o.assignment?.managerId,
        provider: o.assignedProviderId,
      }),
    };
    base.mine ||= o.requesterId === user.id;
    const done = ["FINALIZADO", "CONCLUIDO_VALIDACAO"].includes(o.status);
    const start = o.scheduledStartAt || o.scheduledAt,
      end = o.scheduledEndAt;
    if (start) {
      const last = visitEnd(start, end) ?? start;
      const untimed =
        clock.format(start) === "00:00" &&
        (!end || clock.format(end) === "00:00");
      const lastDay = day(
        new Date(Math.max(start.getTime(), last.getTime() - 1)),
      );
      for (
        let d = day(start) < range.start ? range.start : day(start);
        d <= lastDay && d < range.end;
        d = addDays(d, 1)
      ) {
        const time = untimed
          ? ""
          : (d === day(start) ? clock.format(start) : "00:00") +
            (end ? " – " + (d === day(end) ? clock.format(end) : "24:00") : "");
        put(
          base,
          categories[o.category] + (untimed ? " · A combinar" : ""),
          d,
          done,
          time,
          untimed && !end ? null : last,
        );
      }
    }
    const repair = o.ownerRepair;
    if (
      repair?.deadline &&
      ["active", "reported", "done"].includes(repair.phase)
    )
      put(
        base,
        "Reparo pelo proprietário",
        day(repair.deadline),
        repair.phase !== "active",
      );
    else if (!done)
      put(
        base,
        "Prazo · " + categories[o.category],
        day(o.slaDeadline),
        false,
        "",
        o.slaDeadline,
      );
  }
  const performed = new Set(
    linked
      .filter((v) => ["REALIZADA", "FINALIZADA"].includes(v.status))
      .map((v) => v.id),
  );
  for (const c of contracts) {
    const base: Base = {
      service: "contrato",
      href: "/contratos/" + c.id,
      protocol: protocol(c),
      property: catalog.get(c.propertyId) ?? missing,
      status: stages[c.stage as Stage],
      ...staff({ gestor: c.requesterId, writer: c.managerId }),
    };
    const ready = ["ready", "signing", "done"].includes(c.stage);
    if (["linked", "later"].includes(c.visitPlan) && c.stage !== "done")
      put(
        base,
        "Limite da vistoria",
        c.visitDue,
        performed.has(c.inspectionId || ""),
      );
    put(base, "Confecção", c.draftDue, ready || c.stage === "review");
    put(base, "Conferência", c.reviewDue, ready);
    put(
      base,
      "Assinatura e entrega",
      c.delivered || c.delivery,
      c.stage === "done",
    );
  }
  return entries.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.time.localeCompare(b.time) ||
      a.protocol.localeCompare(b.protocol),
  );
}
