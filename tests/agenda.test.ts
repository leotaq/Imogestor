import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarRange, entryState, preview } from "../src/lib/agenda";

test("agenda cruza ano e mantém segunda a domingo", () => {
  const week = calendarRange("semana", "2027-01-03", "2027-01-01");
  assert.equal(week.start, "2026-12-28");
  assert.equal(week.next, "2027-01-04");
  assert.equal(week.days.length, 7);
});
test("mês bissexto, lista de 30 dias e data inválida", () => {
  const month = calendarRange("mes", "2028-02-15", "2027-01-01");
  assert.ok(month.days.includes("2028-02-29"));
  assert.equal(month.days.length % 7, 0);
  assert.equal(month.next, "2028-03-01");
  assert.equal(
    calendarRange("lista", "2026-12-31", "2027-01-01").days.length,
    30,
  );
  assert.deepEqual(calendarRange("dia", "2026-02-30", "2027-01-01").days, [
    "2027-01-01",
  ]);
});
test("prazo sem horário vale o dia todo e conclusão prevalece", () => {
  const today = "2026-12-23";
  assert.equal(entryState(false, today, today), "open");
  assert.equal(
    entryState(
      false,
      today,
      today,
      new Date("2026-12-23T11:00Z"),
      new Date("2026-12-23T12:00Z"),
    ),
    "late",
  );
  assert.equal(entryState(true, "2026-12-22", today), "done");
});
test("prévia prioriza atrasos, diversifica serviços e preserva a lista completa", () => {
  const done = { state: "done", service: "contrato", time: "" } as const;
  const late = { state: "late", service: "contrato", time: "" } as const;
  const order = { state: "late", service: "ordem", time: "" } as const;
  const rows = [done, late, late, order];
  assert.deepEqual(preview(rows), [late, order]);
  assert.equal(rows[0], done);
});
