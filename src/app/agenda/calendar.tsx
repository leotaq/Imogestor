"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  SlidersHorizontal,
  X,
  ArrowUpRight,
  CalendarDays,
} from "lucide-react";
import {
  preview,
  functions,
  services,
  views,
  type Range,
  type Entry,
  type Staff,
} from "@/lib/agenda";
import { PropertyCode } from "@/components/property-code";
import { PropertyMap } from "@/components/property-map";
import { propertySearchTerm, propertyCodeLabel } from "@/lib/property-code";
import { buttonVariants } from "@/components/ui/button";

const palette = {
  vistoria: "border-blue-500 bg-blue-50 text-blue-950",
  ordem: "border-orange-500 bg-orange-50 text-orange-950",
  contrato: "border-violet-500 bg-violet-50 text-violet-950",
  late: "border-red-500 bg-red-50 text-red-950",
  done: "border-emerald-600 bg-emerald-50 text-emerald-950",
};
const legend = { ...services, late: "Em atraso", done: "Concluídos" };
const pretty = (day: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("pt-BR", {
    ...opts,
    timeZone: "UTC",
  });
const short = (d: string) => pretty(d, { day: "numeric", month: "short" });
const long = (d: string) =>
  pretty(d, { weekday: "long", day: "numeric", month: "long" });
const control = "min-w-0 rounded-lg border bg-card px-3 py-2 text-sm";
const initial = {
  service: "",
  city: "",
  person: "",
  code: "",
  scope: "",
  state: "",
};
export function Calendar({
  range,
  entries,
  today,
}: {
  range: Range;
  entries: Entry[];
  today: string;
}) {
  const { date, days, view, previous, next } = range;
  const router = useRouter();
  const [filters, set] = useState(initial);
  const [selected, select] = useState<Entry | null>(null);
  const popup = useRef<HTMLDialogElement>(null);
  const [expand, toggle] = useState(false);
  const url = (data: string, modo: string = view) =>
    "/agenda?modo=" + modo + "&data=" + data;
  const staff = Object.keys(functions) as Staff[];
  const persons = staff.flatMap((role) =>
    Array.from(
      new Map(
        entries.flatMap((e) => {
          const p = e.people[role];
          return p
            ? [[role + ":" + p.id, functions[role] + " · " + p.name] as const]
            : [];
        }),
      ),
    ).sort((a, b) => a[1].localeCompare(b[1], "pt-BR")),
  );
  const cities = Array.from(
    new Set(
      entries.map((e) => e.property.city).filter((v): v is string => !!v),
    ),
  ).sort();
  const visible = entries.filter(
    (e) =>
      (!filters.service || e.service === filters.service) &&
      (!filters.scope || e.mine) &&
      (!filters.state || filters.state === e.state) &&
      (!filters.city || filters.city === e.property.city) &&
      (!filters.person ||
        staff.some(
          (k) => e.people[k] && k + ":" + e.people[k]?.id === filters.person,
        )) &&
      e.property.code
        .toLowerCase()
        .includes(propertySearchTerm(filters.code).toLowerCase()),
  );
  const month = view === "mes",
    grid = month || view === "semana";
  const label = month
    ? pretty(date, { month: "long", year: "numeric" })
    : view === "dia"
      ? long(date)
      : short(days[0]) +
        " – " +
        short(days[days.length - 1]) +
        " " +
        days[days.length - 1].slice(0, 4);
  const filtered = Object.values(filters).some(Boolean);
  function pick(
    key: keyof typeof initial,
    name: string,
    options: readonly (readonly string[])[],
  ) {
    return (
      <select
        className={control}
        aria-label={name}
        value={filters[key]}
        onChange={(e) => set({ ...filters, [key]: e.target.value })}
      >
        <option value="">{name}</option>
        {filters[key] && !options.some(([k]) => k === filters[key]) && (
          <option value={filters[key]}>Sem registros neste período</option>
        )}
        {options.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    );
  }
  function item(e: Entry) {
    const color = palette[e.state === "open" ? e.service : e.state];
    const text = [
      e.time || "Prazo ou horário a combinar",
      services[e.service],
      e.title,
      propertyCodeLabel(e.property.code),
      e.protocol,
      e.status,
    ].join(" · ");
    return (
      <button
        key={e.href + e.title + e.day}
        title={text}
        aria-label={text}
        onClick={() => {
          select(e);
          popup.current?.showModal();
        }}
        className={
          "grid w-full min-w-0 gap-1 rounded-md border-l-[3px] p-2 text-left text-xs transition hover:brightness-95 focus-visible:ring-2 " +
          color +
          (grid
            ? ""
            : " sm:grid-cols-[9rem_1fr_1.3fr_1fr] sm:items-center sm:p-3")
        }
      >
        <span className="flex flex-wrap items-center gap-1 font-semibold tabular-nums">
          {e.time && <Clock3 size={12} />}
          {e.time || services[e.service]}
          {e.time && (
            <span className="w-full text-left text-[11px] font-normal">
              {services[e.service]}
            </span>
          )}
        </span>
        <strong className="[overflow-wrap:anywhere]">{e.title}</strong>
        <span>
          <PropertyCode code={e.property.code} />
          {!grid && " " + e.property.address}
        </span>
        {!month && (
          <span className="text-[11px] [overflow-wrap:anywhere]">
            {e.protocol}
            {e.state === "late"
              ? " · Em atraso"
              : e.state === "done"
                ? " · Concluído"
                : ""}
          </span>
        )}
      </button>
    );
  }
  function column(day: string) {
    const rows = visible.filter((e) => e.day === day);
    if (!rows.length && view === "lista") return null;
    const deadlines = rows.filter((e) => !e.time),
      appointments = rows.filter((e) => e.time);
    const current = day === today;
    return (
      <section
        key={day}
        className={
          "min-w-0 border-b border-r " +
          (current
            ? "bg-emerald-50/60"
            : month && day.slice(0, 7) !== date.slice(0, 7)
              ? "bg-muted/60"
              : "bg-card")
        }
      >
        <Link
          href={url(day, "dia")}
          className={
            "flex items-center justify-between gap-1 border-b px-2 py-2 text-sm font-semibold hover:underline " +
            (current ? "bg-primary text-white" : "bg-secondary/60")
          }
        >
          <span className="capitalize">
            {grid
              ? pretty(day, { weekday: "short" }).replace(".", "") +
                " " +
                day.slice(-2)
              : long(day)}
          </span>
          {rows.length > 0 && (
            <span className="text-xs font-normal">{rows.length}</span>
          )}
        </Link>
        <div
          className={
            "grid content-start gap-2 p-2 " +
            (month ? "min-h-24" : grid ? "min-h-72" : "")
          }
        >
          {month ? (
            <>
              {preview(rows).map(item)}
              {rows.length > 2 && (
                <Link
                  className="text-xs font-semibold text-primary"
                  href={url(day, "dia")}
                >
                  + {rows.length - 2} mais
                </Link>
              )}
            </>
          ) : (
            <>
              {deadlines.length > 0 && (
                <>
                  <span className="text-xs font-medium text-muted-foreground">
                    Sem horário
                  </span>
                  {(grid ? preview(deadlines) : deadlines).map(item)}
                  {grid && deadlines.length > 2 && (
                    <Link
                      className="text-xs font-semibold text-primary"
                      href={url(day, "dia")}
                    >
                      + {deadlines.length - 2} sem horário
                    </Link>
                  )}
                </>
              )}
              {appointments.length > 0 && (
                <>
                  <span className="border-t pt-2 text-xs font-medium text-muted-foreground">
                    Agendados
                  </span>
                  {appointments.map(item)}
                </>
              )}
              {!rows.length && (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  Livre
                </p>
              )}
            </>
          )}
        </div>
      </section>
    );
  }
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Agenda Geral
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Compromissos e prazos da equipe · Horário de Brasília
          </p>
        </div>
        <nav className="flex rounded-xl border bg-card p-1">
          {Object.entries(views).map(([k, v]) => (
            <Link
              key={k}
              href={url(date, k)}
              aria-current={view === k ? "page" : undefined}
              className={
                "rounded-lg px-3 py-2 text-sm font-medium " +
                (view === k ? "bg-primary text-white" : "hover:bg-secondary")
              }
            >
              {v}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link
          className={control + " font-semibold text-primary"}
          href={url(today, "dia")}
        >
          Hoje
        </Link>
        <Link
          href={url(previous)}
          aria-label="Período anterior"
          className={control}
        >
          <ChevronLeft size={18} />
        </Link>
        <Link href={url(next)} aria-label="Próximo período" className={control}>
          <ChevronRight size={18} />
        </Link>
        <h2 className="mr-auto text-base font-semibold first-letter:uppercase">
          {label}
        </h2>
        <input
          className={control}
          type="date"
          aria-label="Ir para data"
          value={date}
          min="2000-01-01"
          max="2099-12-31"
          onChange={(e) => {
            if (e.target.value && e.target.validity.valid)
              router.push(url(e.target.value));
          }}
        />
        <button
          className={
            control + " flex items-center gap-2 font-semibold text-primary"
          }
          aria-expanded={expand}
          onClick={() => toggle(!expand)}
        >
          <SlidersHorizontal size={16} />
          Filtros{filtered ? " •" : ""}
        </button>
        {filtered && (
          <button
            className="text-sm text-primary underline"
            onClick={() => set(initial)}
          >
            Limpar filtros
          </button>
        )}
      </div>
      {expand && (
        <div className="mb-4 grid gap-2 rounded-xl border bg-secondary/50 p-3 sm:grid-cols-2 xl:grid-cols-3">
          {pick("service", "Todos os serviços", Object.entries(services))}
          {pick("scope", "Toda a equipe", [["mine", "Meus compromissos"]])}
          {pick("person", "Todos os responsáveis", persons)}
          {pick(
            "city",
            "Todas as cidades",
            cities.map((c) => [c, c]),
          )}
          <input
            aria-label="COD do imóvel"
            placeholder="COD do imóvel"
            value={filters.code}
            onChange={(e) => set({ ...filters, code: e.target.value })}
            className={control}
          />
          {pick("state", "Todas as situações", [
            ["late", "Em atraso"],
            ["done", "Concluídos"],
            ["open", "Em aberto"],
          ])}
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {Object.entries(legend).map(([k, v]) => (
          <span key={k} className="flex items-center gap-1.5">
            <i
              className={
                "size-2.5 rounded-full border-[3px] " +
                palette[k as keyof typeof palette]
              }
            />
            {v}
          </span>
        ))}
        <strong className="ml-auto text-foreground" aria-live="polite">
          {visible.length} {visible.length === 1 ? "registro" : "registros"}
        </strong>
      </div>
      <div className="overflow-auto rounded-xl border bg-card shadow-sm">
        {!visible.length && view === "lista" ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Nenhum compromisso nos próximos 30 dias desta seleção.
          </p>
        ) : (
          <div className={grid ? "grid min-w-[875px] grid-cols-7" : ""}>
            {days.map(column)}
          </div>
        )}
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
        <CalendarDays size={16} />
        Prazos e visitas sem horário não bloqueiam a agenda. Selecione um dia
        para ver os detalhes.
      </p>
      <dialog
        ref={popup}
        aria-label="Detalhes do compromisso"
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,32rem)] overflow-auto rounded-xl bg-card p-5 text-foreground shadow-xl backdrop:bg-black/40"
        onClose={() => select(null)}
      >
        {selected && (
          <>
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-primary">
                  {services[selected.service]} · {selected.protocol}
                </p>
                <h2 className="mt-1 text-xl font-semibold">{selected.title}</h2>
              </div>
              <button
                aria-label="Fechar"
                onClick={() => popup.current?.close()}
                className="rounded-md border p-2"
              >
                <X size={18} />
              </button>
            </header>
            <div className="my-4 grid gap-2 text-sm">
              <strong className="capitalize">
                {long(selected.day)} · {selected.time || "Sem horário"}
              </strong>
              <p>
                <PropertyCode code={selected.property.code} />{" "}
                {selected.property.address || "Endereço indisponível"}
              </p>
              <p>
                {selected.status}
                {selected.state === "late" && " · Em atraso"}
              </p>
              {Object.entries(selected.people).map(([k, p]) => (
                <p key={k}>
                  {functions[k as Staff]} · {p.name}
                </p>
              ))}
              {!Object.keys(selected.people).length && (
                <p>Responsável a definir</p>
              )}
            </div>
            <Link className={buttonVariants()} href={selected.href}>
              Abrir{" "}
              {selected.service === "ordem"
                ? "ordem"
                : selected.service === "contrato"
                  ? "contrato"
                  : "vistoria"}
              <ArrowUpRight />
            </Link>
            <PropertyMap property={selected.property} />
          </>
        )}
      </dialog>
    </>
  );
}
