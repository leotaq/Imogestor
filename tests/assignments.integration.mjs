// Usar somente com um banco LOCAL de testes migrado. Todas as contas são fictícias.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname, "127.0.0.1");
const require = createRequire(import.meta.url);
const { getDatabase } = require("../src/lib/db.ts");
const { assignOrder } = require("../src/lib/assignments.ts");
const db = getDatabase();
const id = randomUUID();
const actors = ["GESTOR_PATRIMONIAL", "GESTOR_PATRIMONIAL", "ATENDENTE", "GESTOR_PATRIMONIAL"]
  .map((role,i) => ({ id: randomUUID(), role, name: "Teste " + i, active: i !== 3 }));
const run = (actor, input = { id, intent: "claim" }) => db.$transaction(tx => assignOrder(tx, actor, input));
const read = () => db.ticketAssignment.findUniqueOrThrow({ where: { ticketId: id } });
try {
  await db.user.createMany({ data: actors.map(a => ({ ...a, passwordHash: "disabled" })) });
  await db.ticket.create({ data: {
    id, protocol: id, requesterId: actors[2].id, description: "Cenário de teste local",
    category: "OUTROS", urgency: "MEDIA", slaDeadline: new Date(),
  } });
  await assert.rejects(run(actors[2]), /restrito/);
  const results = await Promise.allSettled(actors.slice(0, 2).map(a => run(a)));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const { managerId, revision } = await read();
  const [a,b] = actors[0].id === managerId ? actors : [actors[1],actors[0]];
  const transfer = { intent: "transfer", id, revision, managerId: b.id, reason: "Férias" };
  await assert.rejects(run(b, transfer), /responsável/);
  await assert.rejects(run(a, { ...transfer, managerId: a.id }), /outro gestor/);
  for (const invalid of actors.slice(2)) {
    await assert.rejects(run(a, { ...transfer, managerId: invalid.id }), /ativo/);
  }
  await run(a, transfer);
  assert.equal((await read()).managerId, b.id);
  assert.equal((await read()).unread, true);
  await assert.rejects(run(a, transfer), /mudou/);
  const ticket = await db.ticket.findUniqueOrThrow({ where: { id }, include: { logs: true } });
  assert.equal(ticket.requesterId, actors[2].id);
  assert.equal(ticket.logs.length, 2);
  assert.ok(ticket.logs.every(l => l.isInternal));
  assert.ok(ticket.logs.some(l => l.details.includes("Férias")));
  await db.ticket.update({ where: { id }, data: { status: "CANCELADO" } });
  await assert.rejects(run(a), /encerrada/);
  await db.ticket.update({ where: { id }, data: { deletedAt: new Date() } });
  await assert.rejects(run(a), /indisponível/);
  console.log("OK concorrência, transferência, aviso, permissões, autoria e histórico");
} finally {
  await db.ticketLog.deleteMany({ where: { ticketId: id } });
  await db.ticket.deleteMany({ where: { id } });
  await db.user.deleteMany({ where: { id: { in: actors.map(a => a.id) } } });
  await db.$disconnect();
}
