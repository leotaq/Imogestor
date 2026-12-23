import test from "node:test";
import assert from "node:assert/strict";
import { assignmentInput } from "../src/lib/assignments";
import { buildTicketFilter } from "../src/lib/ticket-queries";
import { ticketFilters } from "../src/lib/ticket-validation";
import { managesTickets, ticketLogScope, ticketScope, transitionChoices } from "../src/lib/ticket-policy";
import { documentReviewRoles, internalRoles } from "../src/lib/roles";

const actor = { id: "ana", role: "GESTOR_PATRIMONIAL" } as const;

test("gestor patrimonial vê a carteira e não confirma pagamentos nem confere documentos", () => {
  assert.ok(internalRoles.includes(actor.role) && managesTickets(actor));
  assert.deepEqual(ticketScope(actor), { deletedAt: null });
  assert.ok(!documentReviewRoles.includes(actor.role));
  assert.deepEqual(transitionChoices(actor, {
    requesterId: actor.id, assignedProviderId: null, status: "CONCLUIDO_VALIDACAO",
  }), ["CANCELADO"]);
  assert.equal(ticketLogScope({ ...actor, role: "PROPRIETARIO" }).isInternal, false);
});

test("filtros de gestor e autoria independentes na lista e no quadro", async () => {
  for (const view of ["lista", "quadro"]) {
    const filters = ticketFilters.parse({ escopo: "minhas", gestor: "eu", view });
    const where = await buildTicketFilter(actor, filters);
    assert.deepEqual(where.assignment, { managerId: "ana" });
    assert.deepEqual(where.AND, [{ deletedAt: null, requesterId: "ana" }]);
    assert.equal((await buildTicketFilter(actor, { ...filters, gestor: "sem" })).assignment, null);
    assert.equal((await buildTicketFilter({ ...actor, role: "PRESTADOR" }, filters)).assignment, undefined);
  }
});

test("transferência requer justificativa e versão da atribuição", () => {
  const valid = { intent: "transfer", id: "ordem1", managerId: "bruno", revision: crypto.randomUUID(), reason: " Férias " };
  assert.deepEqual(assignmentInput.parse(valid), { ...valid, reason: "Férias" });
  for (const reason of [" ", undefined, "a".repeat(501)]) {
    assert.equal(assignmentInput.safeParse({ ...valid, reason }).success, false);
  }
  assert.equal(assignmentInput.safeParse({ ...valid, revision: "" }).success, false);
});
