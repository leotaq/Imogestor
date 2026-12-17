import test from "node:test";
import assert from "node:assert/strict";
import { nameKey, contactInput, contactFilter } from "../src/lib/contacts";
import { buildTicketFilter } from "../src/lib/ticket-queries";
import { ticketFilters } from "../src/lib/ticket-validation";

test("cadastro normaliza nome e telefone sem confundir vínculo com permissão", () => {
  const data = { name: "  Érica   Souza ", phone: "(51) 99999-9999", kind: "INQUILINO" };
  const row = contactInput.parse(data);
  assert.equal(row.name, "Érica Souza");
  assert.equal(nameKey(row.name), "erica souza");
  assert.equal(row.phone, "+5551999999999");
  assert.equal(contactInput.safeParse({ ...data, kind: "ADMIN" }).success, false);
  assert.equal(contactInput.safeParse({ ...data, phone: "123" }).success, false);
  assert.deepEqual(contactFilter("(51) 999"), { phone: { contains: "51999" } });
});

test("filtro por contato somente para equipe interna", async () => {
  const contato = "b2d782a5-bb71-4532-9741-f8148cb8a9da";
  const filters = ticketFilters.parse({ contato });
  const internal = await buildTicketFilter({ id: "qa", role: "ATENDENTE" }, filters);
  assert.deepEqual(internal.AND, [{ deletedAt: null }, { contactId: contato }]);
  for (const role of ["SOLICITANTE", "PRESTADOR", "PROPRIETARIO"] as const) {
    const user = { id: "qa", role };
    assert.deepEqual(await buildTicketFilter(user, filters), await buildTicketFilter(user, ticketFilters.parse({})));
  }
});
