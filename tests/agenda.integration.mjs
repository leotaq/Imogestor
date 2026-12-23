import assert from "node:assert/strict";
import { createRequire } from "node:module";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname, "127.0.0.1");
assert.equal(process.env.WHATSAPP_DEMO, "1");
const require = createRequire(import.meta.url);
const db = require("../src/lib/db.ts").getDatabase();
const { agendaEntries } = require("../src/lib/agenda-query.ts");
const { calendarRange } = require("../src/lib/agenda.ts");
try {
  const now = new Date("2026-12-23T15:00Z");
  const range = calendarRange("semana", "", "2026-12-23");
  const see = (role, id = "test") => agendaEntries({ role, id }, range, now);
  const entries = await see("ADMIN");
  assert.deepEqual([...new Set(entries.map((e) => e.service))].sort(), [
    "contrato",
    "ordem",
    "vistoria",
  ]);
  assert.ok(entries.every((e) => range.days.includes(e.day)));
  assert.ok(entries.some((e) => e.time));
  const assigned = entries.find((e) => e.people.inspector);
  assert.ok(assigned);
  const inspector = await see("VISTORIADOR", assigned.people.inspector.id);
  assert.ok(
    inspector.length &&
      inspector.every((e) => e.service === "vistoria" && e.mine),
  );
  assert.deepEqual(await see("VISTORIADOR"), []);
  const writer = await see("GESTOR_CONTRATOS");
  assert.ok(writer.length && writer.every((e) => e.service === "contrato"));
  assert.ok(
    (await see("GESTOR_PATRIMONIAL")).every((e) => e.service !== "contrato"),
  );
  assert.ok((await see("ATENDENTE")).every((e) => e.service === "ordem"));
  assert.deepEqual(await see("PROPRIETARIO"), []);
  const day = await agendaEntries(
    { role: "ADMIN", id: "test" },
    calendarRange("dia", "", "2026-12-22"),
    now,
  );
  assert.deepEqual(
    day.map((e) => e.protocol),
    entries.filter((e) => e.day === "2026-12-22").map((e) => e.protocol),
  );
  console.log("Agenda local OK · horários, datas, perfis, isolamento");
} finally {
  await db.$disconnect();
}
