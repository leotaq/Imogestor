import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname, "127.0.0.1");
assert.equal(process.env.WHATSAPP_DEMO, "1");
assert.ok(!process.env.NOVABASE_STORAGE_KEY);
const require = createRequire(import.meta.url);
const db = require("../src/lib/db.ts").createDatabaseClient();
const { saoPauloDateInput } = require("../src/lib/tickets.ts");
const day = saoPauloDateInput(new Date());
const {
  createTask,
  taskSchema,
  changeTask,
  changeSchema,
  linkInspection,
} = require("../src/lib/contract-service.ts");
const { deadlines, defaultConfig } = require("../src/lib/contracts.ts");
const { addDays } = require("../src/lib/inspection-calendar.ts");
const stop = new Error("rollback");
assert.deepEqual(
  deadlines("2027-01-11", { ...defaultConfig, holidays: ["2027-01-08"] }),
  { visitDue: "2027-01-05", draftDue: "2027-01-06", reviewDue: "2027-01-07" },
);
try {
  await db.$transaction(
    async (tx) => {
      const users = [
        "GESTOR",
        "GESTOR_CONTRATOS",
        "GESTOR_CONTRATOS",
        "ADMIN",
        "GESTOR_PATRIMONIAL",
        "VISTORIADOR",
      ].map((role) => ({
        id: randomUUID(),
        role,
        name: role,
        passwordHash: "disabled",
      }));
      await tx.user.createMany({ data: users });
      const [g, w, w2, admin, gp, inspector] = users;
      const other = randomUUID();
      const [{ id: propertyId }] =
        await tx.$queryRaw`SELECT id FROM public.properties LIMIT 2`;
      const delivery = addDays(day, 14);
      const create = (data = {}, a = g) =>
        createTask(
          tx,
          a,
          taskSchema.parse({
            propertyId,
            reasons: ["Contrato de ocupação"],
            subtypes: [],
            delivery,
            priority: false,
            visitPlan: "later",
            ...data,
          }),
        );
      await assert.rejects(create({}, gp), /gestão/);
      await assert.rejects(create({}, w), /gestão/);
      await assert.rejects(create({ reasons: ["Outros"] }), /nome/);
      await assert.rejects(
        create({ reasons: ["Aditivo contratual"] }),
        /subtipo/,
      );
      await assert.rejects(create({ visitPlan: "waived" }), /Justifique/);
      const a = await create({ visitPlan: "now", inspectorId: inspector.id });
      const read = (id) => tx.contractTask.findUniqueOrThrow({ where: { id } });
      const act = async (id, user, intent, fields = {}) =>
        changeTask(
          tx,
          user,
          changeSchema.parse({
            id,
            revision: (await read(id)).revision,
            intent,
            ...fields,
          }),
        );
      const v = (await read(a.id)).inspectionId;
      assert.ok(v);
      await act(a.id, g, "date", {
        delivery: addDays(day, 17),
        note: "Ajuste",
      });
      assert.equal((await read(a.id)).delivery, addDays(day, 17));
      const b = await create({
        reasons: ["Aditivo contratual", "Outros"],
        subtypes: ["Alteração de valor"],
        other: "Teste",
        visitPlan: "waived",
        waiver: "Sem ocupação",
      });
      await assert.rejects(linkInspection(tx, b, g, v), /outro contrato/);
      await assert.rejects(
        linkInspection(tx, { ...b, propertyId: other }, g, v),
        /deste imóvel/,
      );
      const id = b.id;
      await assert.rejects(act(id, g, "take"), /indisponível/);
      await act(id, w, "take");
      await assert.rejects(act(id, w2, "submit"), /indisponível/);
      await assert.rejects(act(id, w, "ask"), /motivo/);
      await act(id, w, "ask", { note: "Informar valor" });
      await act(id, g, "answer", { note: "R$ 1000" });
      await act(id, w, "submit");
      await act(id, g, "correct", { note: "Ajustar prazo" });
      await act(id, w, "submit");
      await act(id, g, "approve");
      await act(id, g, "sign");
      await assert.rejects(act(id, g, "finish"), /datas/);
      await act(id, g, "finish", { signed: day, delivered: day });
      assert.equal((await read(id)).stage, "done");
      await assert.rejects(act(id, w, "take"), /encerrado/);
      await act(a.id, admin, "assign", { managerId: w.id, note: "Fila" });
      await act(a.id, g, "cancel", { note: "Teste" });
      assert.equal((await read(a.id)).stage, "canceled");
      let actor = admin;
      function mock(path, exports) {
        const id = require.resolve(path);
        require.cache[id] = { id, filename: id, loaded: true, exports };
      }
      mock("next/cache", { revalidatePath() {} });
      mock("../src/lib/access.ts", {
        async requireUser(roles) {
          assert.ok(roles.includes(actor.role));
          return actor;
        },
      });
      globalThis.prisma = new Proxy(tx, {
        get: (t, k) => (k === "$transaction" ? (fn) => fn(tx) : t[k]),
      });
      const { save } = require("../src/app/contratos/actions.ts");
      const { GET } = require("../src/app/api/contratos/[id]/route.ts");
      const config = new FormData();
      for (const [key, value] of Object.entries({
        intent: "config",
        visit: "4",
        draft: "3",
        review: "1",
        holidays: "2027-01-01",
        extras: "Termo",
        amendments: "Nova cláusula",
      }))
        config.set(key, value);
      actor = w;
      assert.ok((await save({}, config)).error);
      actor = admin;
      assert.ok((await save({}, config)).success);
      actor = g;
      const form = new FormData();
      for (const [key, value] of Object.entries({
        intent: "create",
        propertyId,
        reasons: "Termo",
        visitPlan: "optional",
        delivery,
      }))
        form.set(key, value);
      form.set("files", new File(["texto"], "teste.pdf"));
      assert.ok((await save({}, form)).error);
      const pdf = "%PDF-1.4\n% teste de anexo local\n%%EOF";
      form.set("files", new File([pdf], "teste.pdf"));
      await assert.rejects(save({}, form), /NEXT_REDIRECT/);
      const file = await tx.contractFile.findFirstOrThrow({
        where: { task: { requesterId: g.id }, name: "teste.pdf" },
      });
      const download = () =>
        GET(null, { params: Promise.resolve({ id: file.id }) });
      actor = w;
      assert.equal(await (await download()).text(), pdf);
      actor = gp;
      await assert.rejects(download());
      throw stop;
    },
    { timeout: 20000 },
  );
} catch (e) {
  if (e !== stop) throw e;
  console.log("Contratos OK · rollback");
} finally {
  await db.$disconnect();
}
