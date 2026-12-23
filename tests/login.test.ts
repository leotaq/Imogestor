import assert from "node:assert/strict";
import test from "node:test";
import { loginKey, loginSchema } from "../src/lib/credentials";
import { parseUserChange } from "../src/lib/user-management";

function account(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ intent: "edit", id: "test", version: "0", role: "GESTOR", ...fields })) {
    form.set(key, value);
  }
  return parseUserChange(form);
}

test("cadastro e login normalizam as três identificações da mesma forma", async () => {
  for (const [field, input, expected] of [
    ["username", " Ana.Souza_1-2 ", "ana.souza_1-2"],
    ["phone", "(51) 99999-1234", "+5551999991234"],
    ["email", " Ana@EXAMPLE.org ", "ana@example.org"],
    ["email", "+teste@example.org", "+teste@example.org"],
  ]) {
    const result = await account({ [field]: input });
    assert.equal(result.intent, "edit");
    const { identifier } = loginSchema.parse({ identifier: input, password: "test" });
    assert.deepEqual(loginKey(identifier), { [field]: expected });
    assert.deepEqual(result.account, { name: "", role: "GESTOR", roles: ["GESTOR"], email: null, username: null, phone: null, [field]: expected });
  }
});

test("não permite apagar o último login nem confundir usuário com telefone ou e-mail", async () => {
  await assert.rejects(account({}), /pelo menos/);
  for (const username of ["12", "51999991234", "ana@example.org", "Ana Souza", "a".repeat(41)]) {
    await assert.rejects(account({ username }), /usuário/);
  }
  await assert.rejects(account({ role: "PRESTADOR", username: "ana" }), /WhatsApp/);
  await account({ role: "PRESTADOR", username: "ana", phone: "51999991234" });
});
