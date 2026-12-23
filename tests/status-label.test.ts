import test from "node:test";
import assert from "node:assert/strict";
import { statusLabel } from "../src/lib/tickets";

test("distingue reparo validado pelo gestor, pagamento e finalização sem pagamento registrado", () => {
  const status = "FINALIZADO";
  assert.equal(statusLabel({ status, ownerCompleted:true, paid:false }), "Finalizado · pelo proprietário");
  assert.equal(statusLabel({ status, ownerCompleted:false, paid:true }), "Finalizado · pago");
  assert.equal(statusLabel({ status, ownerCompleted:false, paid:false }), "Finalizado");
  assert.equal(statusLabel({ status:"EM_EXECUCAO", ownerCompleted:false, paid:false }), "Em execução");
});
