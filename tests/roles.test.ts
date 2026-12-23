import assert from "node:assert/strict";
import test from "node:test";
import { accountRoles, resolveActiveRole, roleDestination, roleScope } from "../src/lib/roles";
import { canReadReport, ticketScope } from "../src/lib/ticket-policy";
import { parseUserChange } from "../src/lib/user-management";

test("cargos mantêm o inicial e eliminam repetições", () => {
  assert.deepEqual(accountRoles("GESTOR", ["VISTORIADOR", "GESTOR"]), ["GESTOR", "VISTORIADOR"]);
  assert.deepEqual(roleScope(["VISTORIADOR"]), {OR:[{role:{in:["VISTORIADOR"]}},{roles:{hasSome:["VISTORIADOR"]}}]});
});

test("a função solicitada precisa estar entre os cargos da conta", () => {
  const available = accountRoles("GESTOR", ["VISTORIADOR"]);
  assert.equal(resolveActiveRole(available, "VISTORIADOR", "GESTOR", "GESTOR"), "VISTORIADOR");
  assert.equal(resolveActiveRole(available, "ADMIN", "VISTORIADOR", "GESTOR"), "VISTORIADOR");
  assert.equal(resolveActiveRole(available, "ADMIN", "PRESTADOR", "GESTOR"), "GESTOR");
  assert.equal(roleDestination("VISTORIADOR"), "/vistorias");
});

test("vistoriador não recebe acesso às ordens de manutenção", () => {
  const actor = {id:"teste", role:"VISTORIADOR"} as const;
  assert.deepEqual(ticketScope(actor), {deletedAt:null, id:{in:[]}});
  assert.equal(canReadReport(actor), false);
});

test("cadastro aceita vários cargos e exige WhatsApp se um deles for prestador", async () => {
  const form = new FormData();
  for(const [key,value] of Object.entries({intent:"edit",id:"conta",version:"0",role:"GESTOR",username:"ana"})) form.set(key,value);
  form.append("roles","GESTOR");
  form.append("roles","VISTORIADOR");
  const result = await parseUserChange(form);
  assert.equal(result.intent,"edit");
  assert.deepEqual(result.account.roles,["GESTOR","VISTORIADOR"]);
  form.append("roles","PRESTADOR");
  await assert.rejects(parseUserChange(form),/WhatsApp/);
  form.append("roles","ADMIN_INEXISTENTE");
  await assert.rejects(parseUserChange(form),/cargos/);
});
