// node --env-file=.env --import tsx tests/order-flow.integration.mjs
// Processo isolado. A transação externa é sempre revertida, inclusive em caso de falha.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const { createDatabaseClient } = require("../src/lib/db.ts");
const db = createDatabaseClient();
let actor;
const files = new Map();
const storage = {
  async put(key, bytes) { files.set(key, bytes); },
  async remove(key) { files.delete(key); },
};
function replaceModule(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
replaceModule("next/cache", { revalidatePath() {} });
replaceModule("next/headers", { headers: async () => new Headers({ "x-forwarded-for": "192.0.2.15" }) });
replaceModule("next/navigation", { useRouter: () => ({}), usePathname: () => "/ordens/lixeira", redirect(path) { throw new Error("redirect " + path); } });
replaceModule("../src/lib/access.ts", {
  async requireUser(roles) {
    assert.ok(actor && (!roles || roles.includes(actor.role)), "Perfil bloqueado");
    return actor;
  },
});
replaceModule("../src/lib/storage.ts", { ...require("../src/lib/storage.ts"), mediaStorage: storage, documentStorage: storage });
delete process.env.NOVABASE_STORAGE_KEY;
process.env.PUBLIC_APP_URL = "https://example.invalid";

const { trackTickets } = require("../src/app/acompanhar/actions.ts");
const { submitPublicTicket } = require("../src/app/abrir-chamado/actions.ts");
const { saveContact } = require("../src/app/pessoas/actions.ts");
const { updateTriage, transitionTicket, addTicketMedia, markTicketPayment, manageOrder } = require("../src/app/ordens/actions.ts");
const { restoreTicket } = require("../src/app/ordens/lixeira/actions.ts");
const { inviteProvider, submitQuote, publishQuotes } = require("../src/app/ordens/cotacoes.ts");
const { decideQuote } = require("../src/app/aprovar/[token]/actions.ts");
const { uploadDocument, recordDocument } = require("../src/app/financeiro/actions.ts");
const { getTicket } = require("../src/lib/ticket-queries.ts");
const { getTicketQuotes } = require("../src/lib/ticket-quotes.ts");
const { getApproval } = require("../src/lib/approval.ts");
const { saoPauloDateInput } = require("../src/lib/tickets.ts");
const { renderToStaticMarkup } = require("react-dom/server");
const TrashPage = require("../src/app/ordens/lixeira/page.tsx").default;
const { restoreOrder } = require("../src/lib/order-management.ts");
const rollback = new Error("rollback");
const tag = "QA-" + randomUUID();
let id;

async function run(user, action, fields, expectError = false) {
  actor = user;
  const form = new FormData();
  if (id && action !== saveContact) form.set("id", id);
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const result = await action({}, form);
  assert.equal(Boolean(result.error), expectError, action.name + " " + (result.error || ""));
  return result;
}

async function flow(tx) {
  // Cada ação usa a mesma transação do cenário, sem commits intermediários.
  globalThis.prisma = new Proxy(tx, {
    get(target, key) {
      if (key === "$transaction") return callback => callback(tx);
      return target[key];
    },
  });
  const account = role => tx.user.findFirstOrThrow({ where: { role, active: true }, select: { id: true, role: true } });
  const admin = await account("ADMIN");
  const manager = await account("GESTOR");
  const [provider, other] = await tx.user.findMany({ where: { role: "PRESTADOR", active: true }, take: 2, select: { id: true, role: true } });
  assert.ok(other, "São necessários dois prestadores ativos.");
  const [property] = await tx.$queryRaw`SELECT min(code) AS code FROM public.properties
    WHERE length(btrim(code)) BETWEEN 1 AND 80 GROUP BY lower(btrim(code)) HAVING count(*) = 1 LIMIT 1`;
  const photo = async color => new File([await sharp({ create: { width: 60, height: 60, channels: 3, background: color } }).png().toBuffer()], "teste.png", { type: "image/png" });
  const contact = { name: tag, phone: "51999991234", kind: "INQUILINO" };
  const fields = { code: property.code, cpf: "52998224725", name: tag,
    requesterType: contact.kind, phone: contact.phone, website: "", description: "Vazamento na torneira da cozinha " + tag,
    category: "HIDRAULICA", urgency: "MEDIA" };
  const intake = await run(null, submitPublicTicket, { ...fields, files: await photo("red") });
  const second = await run(null, submitPublicTicket, { ...fields, category: "ELETRICA" });
  const shared = await run(null, submitPublicTicket, { ...fields, cpf: "11144477735" });
  async function track(phone = "(51) 99999-1234", cpf = "529.982.247-25") {
    const data = new FormData();
    data.set("phone", phone);
    data.set("cpf", cpf);
    return trackTickets(data);
  }
  const list = (await track()).tickets;
  assert.deepEqual(list.map(row => row.protocol), [second.protocol, intake.protocol]);
  assert.deepEqual(Object.keys(list[0]).sort(), ["category", "opened", "protocol", "schedule", "status"]);
  assert.deepEqual((await track("+5551999991234", "11144477735")).tickets.map(row => row.protocol), [shared.protocol]);
  assert.deepEqual((await track("51999991235")).tickets, []);
  await tx.ticket.update({ where: { protocol: second.protocol }, data: { status: "CANCELADO" } });
  console.log("OK consulta por telefone e CPF, dois chamados, isolamento e dados públicos");
  assert.ok(intake.protocol);
  const ticket = await tx.ticket.findUniqueOrThrow({ where: { protocol: intake.protocol } });
  id = ticket.id;
  const read = () => getTicket(admin, id);
  assert.equal((await getTicket(manager, id)).requesterName, tag);
  assert.equal(await getTicket(provider, id), null);
  await run(manager, saveContact, { ...contact, ticket: id });
  assert.ok((await read()).contactId);
  const quoteStage = { from: "NOVO_CHAMADO", to: "EM_COTACAO" };
  await run(manager, transitionTicket, quoteStage, true);
  await run(manager, updateTriage, { responsibility: "PROPRIETARIO", providerId: "" });
  await run(manager, transitionTicket, quoteStage);
  console.log("OK abertura pública, contato e triagem");
  await run(manager, inviteProvider, { provider: provider.id });
  assert.equal(await getTicket(other, id), null);
  const proposal = { labor: "120", material: "35", estimatedDays: "1", warrantyDays: "90", description: "Substituição da torneira" };
  await run(provider, submitQuote, proposal);
  await run(manager, inviteProvider, { provider: other.id });
  await run(other, submitQuote, { ...proposal, labor: "150" });
  assert.equal((await getTicketQuotes(manager, id)).length, 2);
  const [quote] = await getTicketQuotes(provider, id);
  assert.equal((await getTicketQuotes(provider, id)).length, 1);
  assert.equal(quote.total, "155");
  assert.notEqual((await getTicketQuotes(other, id))[0].id, quote.id);
  const publish = async () => new URL((await run(manager, publishQuotes, { recipient: tag, quotes: quote.id })).link).pathname.split("/").pop();
  const token = await publish();
  assert.equal((await getApproval(token)).quotes.length, 1);
  const { noticeFeed } = require("../src/lib/notices.ts");
  const { messageAction } = require("../src/app/ordens/whatsapp.ts");
  actor = admin;
  const pending = (await noticeFeed(actor, id)).notices.find(n => n.template === "approval");
  const messageFields = {
    id, key: pending.key, model: "approval", version: (await read()).updatedAt.toISOString(),
    recipient: tag, phone: "+12025550113", text: "Avalie o orçamento", op: "prepare",
    link: "https://example.invalid/aprovar/" + token,
  };
  assert.ok((await messageAction({ ...messageFields, link: messageFields.link.replace("example.invalid","other.invalid") })).error);
  const participants=[tag,"Outro contato"].map(name=>({id:crypto.randomUUID(),name,phone:messageFields.phone,label:"Outro"}));
  await tx.internalOrder.create({data:{ticketId:id,participants}});
  const sharedFields={...messageFields,key:"manual",model:"custom",link:""};
  assert.match((await messageAction(sharedFields)).error,/identidade/);
  assert.match((await messageAction({...sharedFields,verified:true,recipient:"Pessoa desconhecida"})).error,/identidade/);
  const checked=await messageAction({...sharedFields,verified:true});
  assert.ok(checked.attempt,checked.error);
  assert.ok((await messageAction({...sharedFields,op:"release",attempt:checked.attempt})).success);
  await tx.internalOrder.delete({where:{ticketId:id}});
  const ready = await messageAction(messageFields);
  assert.ok(ready.attempt, ready.error);
  assert.ok(ready.text.endsWith(messageFields.link));
  assert.ok((await noticeFeed(actor, id)).notices.some(n => n.key === pending.key));
  const confirm = { ...messageFields, op: "sent", attempt: ready.attempt };
  const reservation = async () => (await noticeFeed(actor,id)).notices.find(n=>n.key===pending.key);
  assert.match((await reservation()).preparation,/por você até/);
  actor=await account("GESTOR_PATRIMONIAL");
  assert.equal((await reservation()).busy,true);
  assert.match((await reservation()).preparation,/Em preparo por .+ até/);
  assert.ok((await messageAction(messageFields)).error);
  assert.ok((await messageAction({...confirm,op:"release"})).error);
  actor=admin;
  const scope=require("../src/lib/messages.ts").taskScope(pending.key);
  const {config}=await tx.noticeSettings.findUniqueOrThrow({where:{scope}});
  await tx.noticeSettings.update({where:{scope},data:{config:{...config,expires:Date.now()-1}}});
  assert.equal((await reservation()).preparation,undefined);
  assert.match((await messageAction(confirm)).error,/expirou/);
  const retry=await messageAction(messageFields);
  assert.ok(retry.attempt);
  assert.ok((await messageAction(confirm)).error);
  confirm.attempt=retry.attempt;
  assert.ok((await messageAction(confirm)).success);
  assert.ok((await messageAction(confirm)).error);
  assert.ok(!(await noticeFeed(actor, id)).notices.some(n => n.key === pending.key));
  const history = await tx.ticketLog.findMany({ where: { ticketId: id, action: { startsWith: "WhatsApp" } } });
  assert.equal(history.length, 1);
  assert.ok(history[0].isInternal && !history[0].details.includes(token) && !history[0].details.includes(messageFields.phone));
  console.log("OK aprovação pelo WhatsApp, confirmação única e privacidade do histórico");
  assert.equal(await getTicket(other, id), null);
  console.log("OK convites, privacidade de propostas e seleção pela gestora");

  async function recycle() {
    const before = await read();
    const request = { intent: "delete", version: before.updatedAt.toISOString() };
    await run(manager, manageOrder, request, true);
    await assert.rejects(run(admin, manageOrder, request), /redirect \/ordens$/);
    assert.equal(await read(), null);
    assert.deepEqual((await track()).tickets, []);
    assert.equal(await getTicket(provider, id), null);
    const params = { searchParams: Promise.resolve({ q: ticket.protocol }) };
    actor = manager;
    await assert.rejects(TrashPage(params), /Perfil bloqueado/);
    actor = admin;
    const markup = renderToStaticMarkup(await TrashPage(params));
    assert.ok(markup.includes("Restaurar " + ticket.protocol));
    const trashed = await tx.ticket.findFirstOrThrow({ where: { id, deletedAt: { not: null } } });
    const version = trashed.updatedAt.toISOString();
    await assert.rejects(restoreOrder(tx, manager, { id, version }), /administradores/);
    await run(admin, restoreTicket, { version: new Date(0).toISOString() }, true);
    await assert.rejects(run(admin, restoreTicket, { version }), /redirect \/ordens\//);
    await run(admin, restoreTicket, { version }, true);
    assert.ok(!renderToStaticMarkup(await TrashPage(params)).includes("Restaurar " + ticket.protocol));
    const after = await read();
    assert.equal(after.status, before.status);
    assert.equal(after.protocol, before.protocol);
    assert.equal(after.media.length, before.media.length);
    assert.deepEqual(after.paymentPaidAt, before.paymentPaidAt);
    assert.ok(after.logs.some(log => log.action === "Ordem restaurada"));
  }

  await recycle();
  assert.equal(await getApproval(token), null);
  const today = saoPauloDateInput(new Date());
  const decision = { token: await publish(), quote: quote.id, decision: "aprovar", name: tag,
    paymentPayer: "PROPRIETARIO", paymentDocument: "RECIBO", scheduledStart: today, scheduledEnd: today };
  await run(null, decideQuote, decision);
  await run(null, decideQuote, decision, true);
  assert.equal((await read()).assignedProviderId, provider.id);
  await run(manager, transitionTicket, { from: "APROVADO_AGENDAMENTO", to: "EM_EXECUCAO" });
  const active = (await track()).tickets;
  assert.equal(active.length, 1);
  assert.equal(active[0].status, "Em execução");
  assert.ok(active[0].schedule);
  const finish = { from: "EM_EXECUCAO", to: "CONCLUIDO_VALIDACAO" };
  await run(provider, transitionTicket, finish, true);
  await run(provider, addTicketMedia, { stage: "EXECUCAO_ANTES", files: await photo("blue") });
  await run(provider, addTicketMedia, { stage: "EXECUCAO_DEPOIS", files: await photo("green") });
  await run(provider, transitionTicket, finish);
  console.log("OK restauração, novo link, aprovação, agenda, fotos e término");
  await run(provider, uploadDocument, { version: "", file: await photo("white") });
  const latest = await tx.ticketLog.findFirstOrThrow({ where: { ticketId: id, action: "Documento financeiro enviado" } });
  await run(manager, recordDocument, { version: latest.id, reference: tag });
  await run(provider, markTicketPayment, { paid: "true" });
  assert.equal((await read()).status, "FINALIZADO");
  await recycle();
  assert.equal(await tx.financialDocument.count({ where: { ticketId: id } }), 1);
  assert.equal((await getTicketQuotes(manager, id)).find(row => row.status === "APROVADO").total, "155");
  assert.equal(files.size, 4);
  assert.deepEqual((await track()).tickets, []);
  for (let i = 0; i < 6; i++) assert.deepEqual((await track()).tickets, []);
  assert.match((await track()).error, /Limite/);
  console.log("OK cancelamento, lixeira, agenda, finalização e limite de consulta");
  console.log("OK recibo, conferência, pagamento e restauração da ordem paga");
  throw rollback;
}

try {
  await assert.rejects(db.$transaction(flow, { timeout: 30000 }), error => error === rollback);
  assert.equal(await db.ticket.count({ where: { id } }), 0);
  assert.equal(await db.contact.count({ where: { name: tag } }), 0);
  console.log("OK transação revertida");
} finally {
  delete globalThis.prisma;
  await db.$disconnect();
}
