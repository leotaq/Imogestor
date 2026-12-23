import { addDays, weekOf } from "./inspection-calendar";
import { parseSaoPauloDate } from "./tickets";
import type { MapAddress } from "./property-map";

export const views = {
  dia: "Dia",
  semana: "Semana",
  mes: "Mês",
  lista: "Lista",
};
export const services = {
  vistoria: "Vistorias",
  ordem: "Manutenções",
  contrato: "Contratos",
};
export type Service = keyof typeof services;
export const functions = {
  gestor: "Gestão",
  inspector: "Vistoriador",
  provider: "Prestador",
  writer: "Gestor de contratos",
};
export type Staff = keyof typeof functions;
export type Entry = {
  service: Service;
  href: string;
  protocol: string;
  title: string;
  day: string;
  time: string;
  status: string;
  state: "done" | "late" | "open";
  property: MapAddress & { code: string };
  people: Partial<Record<Staff, { id: string; name: string }>>;
  mine: boolean;
};
export function calendarRange(mode: string, requested: string, today: string) {
  const view = Object.hasOwn(views, mode)
    ? (mode as keyof typeof views)
    : "semana";
  const date =
    typeof requested === "string" &&
    /^20\d\d-/.test(requested) &&
    parseSaoPauloDate(requested)
      ? requested
      : today;
  const first = date.slice(0, 7) + "-01",
    nextMonth = addDays(first, 32).slice(0, 7) + "-01";
  const start =
    view === "semana" ? weekOf(date) : view === "mes" ? weekOf(first) : date;
  const length =
    view === "dia"
      ? 1
      : view === "semana"
        ? 7
        : view === "lista"
          ? 30
          : (Date.parse(addDays(weekOf(addDays(nextMonth, -1)), 7)) -
              Date.parse(start)) /
            86400000;
  const previous =
    view === "mes"
      ? addDays(first, -1).slice(0, 7) + "-01"
      : addDays(start, -length);
  const next = view === "mes" ? nextMonth : addDays(start, length);
  return {
    view,
    date,
    start,
    end: addDays(start, length),
    previous,
    next,
    days: Array.from({ length }, (_, i) => addDays(start, i)),
  };
}
export type Range = ReturnType<typeof calendarRange>;
export function entryState(
  done: boolean,
  day: string,
  today: string,
  end?: Date | null,
  now = new Date(),
): Entry["state"] {
  return done ? "done" : (end ? end < now : day < today) ? "late" : "open";
}

// Preserve the full day order. Only the two compact preview slots use priority.
export function preview<T extends Pick<Entry, "state" | "service" | "time">>(
  rows: T[],
) {
  const rank = { late: 0, open: 1, done: 2 };
  const sorted = [...rows].sort((a, b) => rank[a.state] - rank[b.state]);
  if (sorted.length <= 2) return sorted;
  const [first, ...rest] = sorted;
  const second =
    rest.find(
      (e) => e.state === rest[0].state && e.service !== first.service,
    ) ?? rest[0];
  return [first, second];
}
