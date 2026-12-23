"use client";
import { PropertyCode } from "@/components/property-code";
import { useState, useTransition } from "react";
import { CalendarDays, MapPin, FileText } from "lucide-react";
import { PropertyEditor } from "@/components/property-editor";
import { searchInspectionProperties } from "@/app/vistorias/actions";
import { visitOptions } from "@/app/contratos/actions";
import {
  reasons,
  subtypes,
  deadlines,
  fmt,
  validDate,
  type Config,
} from "@/lib/contracts";
import { card, fields, Files } from "./common";
import { Form } from "./form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
type Property = { id: string; code: string; address: string };
export function Cadastro() {
  const [saved, set] = useState("");
  return (
    <details className={card}>
      <summary className="cursor-pointer font-semibold text-primary">
        Cadastrar imóvel
      </summary>
      {saved && <p>Imóvel <PropertyCode code={saved}/> cadastrado.</p>}
      <PropertyEditor onSaved={(p) => set(p.code)} />
    </details>
  );
}
export function NewContract({
  initial,
  cfg,
  today,
  inspectors,
}: {
  initial?: Property;
  cfg: Config;
  today: string;
  inspectors: { id: string; name: string }[];
}) {
  const [p, set] = useState(initial),
    [term, search] = useState(""),
    [found, results] = useState<Property[]>(),
    [adding, add] = useState(false),
    [busy, run] = useTransition();
  const [selected, choose] = useState<string[]>([]),
    [subs, amend] = useState<string[]>([]),
    [date, change] = useState(""),
    [plan, mode] = useState(""),
    [options, list] = useState<Awaited<ReturnType<typeof visitOptions>>>([]);
  const occupancy = selected.includes(reasons[0]),
    ad = selected.includes(reasons[1]),
    visit = plan || (occupancy ? "later" : "optional");
  const due = validDate.safeParse(date).success ? deadlines(date, cfg) : null;
  function checkboxes(
    name: string,
    values: string[],
    current: string[],
    update: (v: string[]) => void,
  ) {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {[...new Set(values)].map((v) => (
          <label
            key={v}
            className="grid-cols-[auto_1fr] items-center rounded-lg border p-3 has-checked:bg-secondary"
          >
            <input
              type="checkbox"
              name={name}
              value={v}
              checked={current.includes(v)}
              onChange={(e) => {
                update(
                  e.target.checked
                    ? [...current, v]
                    : current.filter((x) => x !== v),
                );
                if (v === reasons[0] && plan === "optional") mode("");
              }}
            />
            {v}
          </label>
        ))}
      </div>
    );
  }
  const heading =
    "flex items-center gap-2 font-semibold text-base [&>svg]:size-5 [&>svg]:text-primary";
  return (
    <div className="grid gap-4">
      <section className={card}>
        <h2 className={heading}>
          <MapPin />
          Imóvel
        </h2>
        {p ? (
          <div className="flex justify-between gap-3 rounded-lg bg-secondary p-3">
            <span><PropertyCode code={p.code}/> {p.address}</span>
            <button
              className="text-primary"
              onClick={() => {
                set(undefined);
                mode("");
                list([]);
              }}
            >
              Trocar
            </button>
          </div>
        ) : adding ? (
          <PropertyEditor
            onSaved={(x) => {
              set(x);
              add(false);
            }}
            onCancel={() => add(false)}
          />
        ) : (
          <>
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () =>
                  results(await searchInspectionProperties(term)),
                );
              }}
            >
              <Input
                className="min-w-40 flex-1"
                aria-label="Pesquisar imóvel"
                placeholder="COD ou endereço"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
              <Button disabled={busy || term.trim().length < 2}>Buscar</Button>
              <Button type="button" variant="outline" onClick={() => add(true)}>
                Cadastrar imóvel
              </Button>
            </form>
            {found?.length === 0 && "Nenhum imóvel encontrado."}
            {found?.map((x) => (
              <button
                key={x.id}
                className="rounded-md border p-3 text-left hover:bg-secondary"
                onClick={() => set(x)}
              >
                <PropertyCode code={x.code}/> · {x.address}
              </button>
            ))}
          </>
        )}
      </section>
      <Form intent="create" label="Criar solicitação" disabled={!p || busy}>
        <input type="hidden" name="propertyId" value={p?.id || ""} />
        <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="grid gap-4">
            <section className={card}>
              <h2 className={heading}>
                <FileText />
                Motivos da solicitação
              </h2>
              Marque uma ou mais opções.
              {checkboxes(
                "reasons",
                [...reasons, ...cfg.extras],
                selected,
                choose,
              )}
              {ad && (
                <>
                  <strong>Tipos de aditivo</strong>
                  {checkboxes(
                    "subtypes",
                    [...subtypes, ...cfg.amendments],
                    subs,
                    amend,
                  )}
                </>
              )}
              {(selected.includes("Outros") ||
                (ad && subs.includes("Outros"))) && (
                <label>
                  Nome do serviço
                  <input name="other" required maxLength={250} />
                </label>
              )}
            </section>
            <section className={card}>
              <h2 className={heading}>Dados para confecção</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(fields)
                  .slice(0, -1)
                  .map(([key, v]) => (
                    <label key={key}>
                      {v}
                      <input
                        name={key}
                        maxLength={250}
                        type={key === "start" ? "date" : "text"}
                      />
                    </label>
                  ))}
              </div>
              <label>
                {fields.conditions}
                <textarea name="conditions" maxLength={3000} />
              </label>
              <Files />
            </section>
          </div>
          <section className={card}>
            <h2 className={heading}>
              <CalendarDays />
              Prazos e vistoria
            </h2>
            <label>
              Assinatura e entrega prevista
              <input
                type="date"
                name="delivery"
                min={today}
                required
                value={date}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            {due && (
              <div className="grid gap-2 rounded-lg bg-secondary p-3">
                {[
                  ["Vistoria", due.visitDue],
                  ["Confecção", due.draftDue],
                  ["Conferência", due.reviewDue],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className={
                      "flex justify-between " +
                      (v < today ? "text-destructive" : "")
                    }
                  >
                    {k}
                    <b>
                      {fmt(v)}
                      {v < today ? " · vencido" : ""}
                    </b>
                  </div>
                ))}
              </div>
            )}
            <label>
              Vistoria de ocupação
              <select
                name="visitPlan"
                value={visit}
                onChange={(e) => {
                  mode(e.target.value);
                  if (p && e.target.value === "linked")
                    run(async () => list(await visitOptions(p.id)));
                }}
              >
                {!occupancy && <option value="optional">Não prevista</option>}
                <option value="later">Solicitar depois</option>
                <option value="now">Solicitar agora</option>
                <option value="linked" disabled={!p}>
                  Vincular existente
                </option>
                <option value="waived">Dispensar com justificativa</option>
              </select>
            </label>
            {visit === "waived" && (
              <label>
                Justificativa
                <textarea name="waiver" required minLength={3} />
              </label>
            )}
            {visit === "now" && (
              <label>
                Vistoriador
                <select name="inspectorId">
                  <option value="">A definir</option>
                  {inspectors.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {visit === "linked" && (
              <select
                required
                name="inspectionId"
                aria-label="Vistoria existente"
              >
                <option value="">
                  {options.length ? "Selecione" : "Nenhuma vistoria disponível"}
                </option>
                {options.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.protocol} · {i.status}
                  </option>
                ))}
              </select>
            )}
            <label className="grid-cols-[auto_1fr]">
              <input name="priority" type="checkbox" />
              Prioridade alta
            </label>
          </section>
        </div>
      </Form>
    </div>
  );
}
