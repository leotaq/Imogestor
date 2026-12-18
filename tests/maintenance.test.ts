import { orderChange } from "../src/lib/order-management";
import test from "node:test";
import assert from "node:assert/strict";
import { queueConditions, buildTicketFilter, getDashboard } from "../src/lib/ticket-queries";
import { ticketFilters } from "../src/lib/ticket-validation";
import { paymentGroup } from "../src/lib/finance";
import { ticketLogScope, ticketScope, openQuoteInvitation } from "../src/lib/ticket-policy";

test("virada do dia em São Paulo e separação das filas", () => {
  const now = new Date("2026-12-12T02:59:00Z");
  const queues = queueConditions(now);
  assert.deepEqual(queues.atrasadas.slaDeadline, { lt: now });
  assert.deepEqual(queues.hoje.slaDeadline, { gte: now, lt: new Date("2026-12-12T03:00:00Z") });
  assert.deepEqual(queues.abertas.status.notIn, ["FINALIZADO", "CANCELADO"]);
  assert.deepEqual(queues.pendentes.status.in, ["NOVO_CHAMADO", "EM_COTACAO", "AGUARDANDO_APROVACAO", "APROVADO_AGENDAMENTO"]);
});

test("dia de abertura preserva o escopo pessoal e a fila", async () => {
  const filters = ticketFilters.parse({ dia: "2026-12-11", escopo: "minhas", fila: "abertas" });
  const where = await buildTicketFilter({ id: "qa", role: "ATENDENTE" }, filters);
  assert.deepEqual(where.AND, [{ deletedAt: null, requesterId: "qa" }, queueConditions(new Date()).abertas, {
    createdAt: { gte: new Date("2026-12-11T03:00:00Z"), lt: new Date("2026-12-12T03:00:00Z") },
  }]);
  assert.equal(ticketFilters.parse({ dia: "2026-02-30" }).dia, undefined);
});

test("perfis externos não consultam o painel ou registros internos", async () => {
  for (const role of ["PRESTADOR", "PROPRIETARIO", "SOLICITANTE"] as const) {
    const user = { id: "qa", role };
    await assert.rejects(getDashboard(user), /restrito/);
    assert.equal(ticketLogScope(user).isInternal, false);
  }
  assert.equal(ticketLogScope({ id: "qa", role: "ATENDENTE" }).isInternal, false);
});

test("serviço em execução, a pagar e pago ficam em grupos diferentes", () => {
  assert.equal(paymentGroup(null, "EM_EXECUCAO"), "previstos");
  assert.equal(paymentGroup(null, "CONCLUIDO_VALIDACAO"), "pendentes");
  assert.equal(paymentGroup(new Date(), "FINALIZADO"), "pagos");
});

test("exclusão retira a ordem de todos os perfis, convites e filas", () => {
  for (const role of ["ADMIN", "GESTOR", "ATENDENTE", "PRESTADOR", "PROPRIETARIO", "SOLICITANTE"] as const) {
    assert.equal(ticketScope({ id: "qa", role }).deletedAt, null);
  }
  assert.equal(openQuoteInvitation.deletedAt, null);
  for (const filter of Object.values(queueConditions(new Date()))) assert.equal(filter.deletedAt, null);
});

test("exclusão exige a ordem e a versão, sem digitação do protocolo", () => {
  const command = { intent: "delete", id: "qa", version: new Date().toISOString() };
  assert.deepEqual(orderChange.parse(command), command);
  assert.equal(orderChange.safeParse({ ...command, version: undefined }).success, false);
  assert.equal(orderChange.safeParse({ ...command, id: "" }).success, false);
});
