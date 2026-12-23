import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname, "127.0.0.1");
assert.equal(process.env.WHATSAPP_DEMO, "1");
const require = createRequire(import.meta.url);
const db = require("../src/lib/db.ts").createDatabaseClient();
const {
  applyUserChange,
  parseUserChange,
} = require("../src/lib/user-management.ts");
const {
  canReadReport,
  managesTickets,
  ticketScope,
} = require("../src/lib/ticket-policy.ts");
const { canReversePayment } = require("../src/lib/payment-permissions.ts");
const { activeManagers } = require("../src/lib/assignments.ts");
const {
  contractRoles,
  assignmentRoles,
  documentReviewRoles,
  roleDestination,
} = require("../src/lib/roles.ts");
const { canSeeInspection } = require("../src/lib/inspections.ts");
const rollback = Error("rollback");
try {
  await db.$transaction(
    async (tx) => {
      const people = ["ADMIN", "ADMIN_EMPRESA", "GERENCIA", "RH"].map(
        (role) => ({
          id: randomUUID(),
          role,
          roles: [role],
          name: "Conta Teste",
          username: "demo" + randomUUID().slice(0, 10),
          passwordHash: "disabled",
        }),
      );
      await tx.user.createMany({ data: people });
      const [owner, boss, manager, hr] = people;
      const change = (actor, data) => applyUserChange(tx, actor, data);
      const cmd = (who, role, roles = [role]) => ({
        intent: "edit",
        version: 0,
        id: who.id,
        account: {
          role,
          roles,
          name: who.name,
          username: who.username,
          email: null,
          phone: null,
        },
      });
      for (const actor of people) {
        assert.equal(roleDestination(actor.role), "/gestao");
        assert.equal(canSeeInspection(actor, { inspectorId: null }), true);
        for (const check of [
          canReadReport(actor),
          managesTickets(actor),
          canReversePayment(actor),
          contractRoles.includes(actor.role),
          assignmentRoles.includes(actor.role),
          documentReviewRoles.includes(actor.role),
        ])
          assert.equal(check, actor !== hr);
        for (const intent of ["delete", "deactivate", "activate"])
          await assert.rejects(
            change(actor, { id: owner.id, version: 0, intent }),
          );
        if (actor !== owner)
          await assert.rejects(change(actor, cmd(owner, "ATENDENTE")));
        await assert.rejects(
          change(actor, {
            ...cmd(actor, "ADMIN"),
            intent: "create",
            personId: null,
            passwordHash: "disabled",
          }),
          /conceder/,
        );
      }
      assert.deepEqual(ticketScope(hr).id, { in: [] });
      await assert.rejects(change(owner, cmd(owner, "ATENDENTE")));
      assert.equal((await activeManagers(tx, [owner.id])).length, 0);
      await change(
        owner,
        cmd(owner, "ADMIN", [
          "ADMIN",
          "GESTOR_PATRIMONIAL",
          "VISTORIADOR",
          "RH",
          "GERENCIA",
          "ADMIN_EMPRESA",
        ]),
      );
      assert.equal((await activeManagers(tx, [owner.id])).length, 1);
      await change(owner, cmd(owner, "ADMIN"));
      assert.equal((await activeManagers(tx, [owner.id])).length, 0);
      await assert.rejects(change(hr, cmd(manager, "VISTORIADOR")));
      await assert.rejects(change(manager, cmd(hr, "RH", ["RH", "GESTOR"])));
      const f = new FormData();
      const login = "rh" + randomUUID().slice(0, 10);
      for (const [k, v] of Object.entries({
        intent: "create",
        username: login,
        name: "Teste operações",
        role: "GESTOR",
      }))
        f.set(k, v);
      await change(hr, await parseUserChange(f, "RH"));
      const employee = await tx.user.findUniqueOrThrow({
        where: { username: login },
      });
      assert.equal(employee.active, false);
      const activate = { intent: "activate", id: employee.id, version: 0 };
      await assert.rejects(change(hr, activate));
      await assert.rejects(change(boss, activate), /senha/);
      await assert.rejects(
        change(hr, { ...cmd(employee, "GESTOR"), passwordHash: "test" }),
      );
      await change(manager, {
        ...cmd(employee, "GESTOR"),
        passwordHash: "disabled",
      });
      await change(boss, { ...activate, version: 1 });
      assert.equal(
        (await tx.user.findUniqueOrThrow({ where: { id: employee.id } }))
          .active,
        true,
      );
      throw rollback;
    },
    { timeout: 15000 },
  );
} catch (e) {
  if (e !== rollback) throw e;
  console.log("OK novos cargos e proteção de acesso");
} finally {
  await db.$disconnect();
}
