import { isExecutive, executives } from "./roles";
import { z } from "zod";
import type { Prisma, ContractTask } from "@/generated/prisma/client";
import type { Actor } from "./ticket-policy";
import { getNovabaseProperties } from "./novabase-catalog";
import { OperationError } from "./ticket-write";
import { saoPauloDateInput, parseSaoPauloDate } from "./tickets";
import { createInspection } from "./inspection-service";
import { requestSchema } from "./inspections";
import {
  configOf,
  deadlines,
  reasons,
  subtypes,
  transitions,
  availableActions,
  terminal,
  validDate,
  fmt,
  protocol,
  isRequester,
  stages,
  type Stage,
  type Transition,
} from "./contracts";

type Tx = Prisma.TransactionClient;
const today = () => saoPauloDateInput(new Date());
function fail(msg: string): never {
  throw new OperationError(msg);
}
const field = z.string().trim().max(250).default("");
const note = z.string().trim().max(3000).default("");
export const taskSchema = z.object({
  propertyId: z.uuid(),
  reasons: z.array(field).min(1),
  subtypes: z.array(field),
  other: field,
  delivery: validDate,
  priority: z.boolean(),
  visitPlan: z.enum(["now", "later", "linked", "waived", "optional"]),
  inspectionId: field,
  waiver: note,
  owner: field,
  tenant: field,
  guarantee: field,
  rent: field,
  start: field,
  term: field,
  conditions: note,
  inspectorId: field,
});
export const changeSchema = z.object({
  id: z.uuid(),
  revision: z.coerce.number().int().nonnegative(),
  intent: z.string(),
  note,
  delivery: field,
  signed: field,
  delivered: field,
  inspectionId: field,
  inspectorId: field,
  managerId: field,
});
export async function record(
  tx: Tx,
  r: ContractTask,
  a: Actor,
  title: string,
  note = "",
) {
  await tx.contractEvent.create({
    data: {
      contractId: r.id,
      actorId: a.id,
      actorRole: a.role,
      title,
      note,
      stage: r.stage,
    },
  });
}
export async function linkInspection(
  tx: Tx,
  r: ContractTask,
  a: Actor,
  id: string,
) {
  if (
    ![...executives,"GESTOR"].includes(a.role) ||
    r.stage === "canceled" ||
    !z.uuid().safeParse(id).success
  )
    fail("Vínculo indisponível.");
  const visit = await tx.inspection.findUnique({ where: { id } });
  if (
    !visit ||
    visit.propertyId !== r.propertyId ||
    visit.type !== "OCUPACAO" ||
    visit.status === "CANCELADA"
  )
    fail("Escolha uma vistoria de ocupação válida deste imóvel.");
  if (
    r.inspectionId &&
    (await tx.inspection.findUnique({ where: { id: r.inspectionId } }))
      ?.status !== "CANCELADA"
  )
    fail("Já existe uma vistoria vinculada.");
  if (await tx.contractTask.findUnique({ where: { inspectionId: id } }))
    fail("Vistoria já vinculada a outro contrato.");
  const updated = await tx.contractTask.updateMany({
    where: { id: r.id, revision: r.revision },
    data: { inspectionId: id, visitPlan: "linked", revision: { increment: 1 } },
  });
  if (!updated.count) fail("O pedido mudou. Atualize a página.");
  await record(
    tx,
    r,
    a,
    "Vistoria vinculada",
    visit.protocol + " · Limite " + fmt(r.visitDue),
  );
  await tx.inspectionEvent.create({
    data: {
      inspectionId: id,
      actorId: a.id,
      actorRole: a.role,
      action: "Contrato vinculado",
      note:
        protocol(r) +
        " · Entrega " +
        fmt(r.delivery) +
        " · Limite da vistoria " +
        fmt(r.visitDue),
    },
  });
}
async function newVisit(
  tx: Tx,
  r: ContractTask,
  a: Actor,
  inspectorId: string,
) {
  if (r.visitDue < today())
    fail(
      "O prazo calculado já passou. Revise a entrega ou escolha solicitar depois.",
    );
  const v = await createInspection(
    tx,
    a,
    requestSchema.parse({
      propertyId: r.propertyId,
      type: "OCUPACAO",
      inspectorId,
      desiredBy: r.visitDue,
      priority: r.priority,
    }),
  );
  await linkInspection(tx, r, a, v.id);
}
export async function createTask(
  tx: Tx,
  a: Actor,
  input: z.infer<typeof taskSchema>,
) {
  if (!["GESTOR", ...executives].includes(a.role))
    fail("Apenas a gestão de locações pode solicitar.");
  const {
    propertyId,
    delivery,
    priority,
    other,
    visitPlan,
    inspectionId,
    waiver,
    inspectorId,
    reasons: chosen,
    subtypes: subs,
    ...details
  } = input;
  const cfg = configOf(
    (await tx.contractSettings.findUnique({ where: { id: 1 } }))?.config,
  );
  if (!(await getNovabaseProperties([propertyId], tx)).length)
    fail("Imóvel indisponível.");
  if (
    delivery < today() ||
    (details.start && !parseSaoPauloDate(details.start))
  )
    fail("Confira as datas informadas.");
  if (
    chosen.some((x) => ![...reasons, ...cfg.extras].includes(x)) ||
    subs.some((x) => ![...subtypes, ...cfg.amendments].includes(x))
  )
    fail("Confira os motivos.");
  if (chosen.includes(reasons[1]) !== !!subs.length)
    fail("Selecione o subtipo do aditivo.");
  if ([...chosen, ...subs].includes("Outros") && !other)
    fail("Informe o nome do serviço.");
  if (visitPlan === "optional" && chosen.includes(reasons[0]))
    fail("Indique como tratar a vistoria de ocupação.");
  if (visitPlan === "waived" && waiver.length < 3)
    fail("Justifique a dispensa.");
  const dates = deadlines(delivery, cfg);
  const row = await tx.contractTask.create({
    data: {
      propertyId,
      delivery,
      priority,
      reasons: [...new Set(chosen)],
      subtypes: [...new Set(subs)],
      other,
      details,
      requesterId: a.id,
      ...dates,
      visitPlan: ["now", "linked"].includes(visitPlan) ? "later" : visitPlan,
      waiver: visitPlan === "waived" ? waiver : "",
    },
  });
  await record(
    tx,
    row,
    a,
    "Solicitação recebida",
    "Entrega " +
      fmt(delivery) +
      " · Confecção " +
      fmt(row.draftDue) +
      (row.waiver ? " · Dispensa da vistoria: " + row.waiver : ""),
  );
  if (visitPlan === "now") await newVisit(tx, row, a, inspectorId);
  if (visitPlan === "linked") await linkInspection(tx, row, a, inspectionId);
  return row;
}
export async function changeTask(
  tx: Tx,
  a: Actor,
  input: z.infer<typeof changeSchema>,
) {
  const { id, revision, intent, note, delivery, signed, delivered } = input;
  const row = await tx.contractTask.findUnique({ where: { id } });
  if (!row || revision !== row.revision)
    fail("O pedido mudou. Atualize a página.");
  const requester = isRequester(row, a);
  const writer = a.role === "GESTOR_CONTRATOS" && row.managerId === a.id;
  if (intent === "link" && ["GESTOR", ...executives].includes(a.role)) {
    await linkInspection(tx, row, a, input.inspectionId);
    return;
  }
  if (terminal.includes(row.stage)) fail("Pedido encerrado.");
  if (intent === "visit" && ["GESTOR", ...executives].includes(a.role)) {
    await newVisit(tx, row, a, input.inspectorId);
    return;
  }
  let data: Prisma.ContractTaskUncheckedUpdateManyInput = {},
    title = "",
    text = note;
  if (intent === "date" && requester) {
    if (
      !parseSaoPauloDate(delivery) ||
      delivery < today() ||
      delivery === row.delivery
    )
      fail("Escolha uma nova data válida.");
    const cfg = configOf(
      (await tx.contractSettings.findUnique({ where: { id: 1 } }))?.config,
    );
    data = { delivery, ...deadlines(delivery, cfg) };
    title = "Prazo alterado";
    text = fmt(row.delivery) + " → " + fmt(delivery) + " · " + note;
  } else if (intent === "cancel" && requester) {
    data = { stage: "canceled" };
    title = "Pedido cancelado";
  } else if (intent === "waive" && requester && !row.inspectionId) {
    data = { visitPlan: "waived", waiver: note };
    title = "Vistoria dispensada";
  } else if (intent === "assign" && isExecutive(a.role)) {
    const person = await tx.user.findFirst({
      where: {
        id: input.managerId,
        active: true,
        OR: [
          { role: "GESTOR_CONTRATOS" },
          { roles: { has: "GESTOR_CONTRATOS" } },
        ],
      },
    });
    if (!person) fail("Responsável indisponível.");
    data = {
      managerId: person.id,
      stage: row.stage === "received" ? "drafting" : row.stage,
    };
    title = "Responsável definido";
    text = person.name + " · " + note;
  } else if (intent === "comment" && (requester || writer)) {
    title = "Registro da equipe";
  } else {
    if (!availableActions(row, a).includes(intent as Transition))
      fail("Ação indisponível para esta função ou etapa.");
    const [, stage, label] = transitions[intent as Transition];
    data = { stage };
    title = label + " · " + stages[stage as Stage];
    if (intent === "take") data.managerId = a.id;
    if (intent === "finish") {
      if (
        !parseSaoPauloDate(signed) ||
        !parseSaoPauloDate(delivered) ||
        signed > delivered ||
        delivered > today() ||
        signed < saoPauloDateInput(row.createdAt)
      )
        fail("Confira as datas reais de assinatura e entrega.");
      data.signed = signed;
      data.delivered = delivered;
      text =
        "Assinatura " +
        fmt(signed) +
        " · Entrega " +
        fmt(delivered) +
        " · " +
        note;
    }
  }
  if (
    [
      "date",
      "cancel",
      "ask",
      "answer",
      "correct",
      "waive",
      "comment",
      "assign",
    ].includes(intent) &&
    note.length < 3
  )
    fail("Informe o motivo ou a resposta.");
  const changed = await tx.contractTask.updateMany({
    where: { id, revision },
    data: { ...data, revision: { increment: 1 } },
  });
  if (!changed.count) fail("O pedido mudou. Atualize a página.");
  const updated = await tx.contractTask.findUniqueOrThrow({ where: { id } });
  await record(tx, updated, a, title, text);
  if (row.inspectionId && ["date", "cancel"].includes(intent)) {
    const message =
      protocol(row) +
      " · " +
      (intent === "date"
        ? "Nova entrega " + fmt(delivery) + " · Limite " + fmt(updated.visitDue)
        : "Contrato cancelado") +
      " · Confira a agenda.";
    const visit = await tx.inspection.findUniqueOrThrow({
      where: { id: row.inspectionId },
    });
    const event = await tx.inspectionEvent.create({
      data: {
        inspectionId: visit.id,
        actorId: a.id,
        actorRole: a.role,
        action: title,
        note: message,
      },
    });
    if (visit.inspectorId)
      await tx.inspectionNotice.create({
        data: {
          eventId: event.id,
          recipientId: visit.inspectorId,
          recipientRole: "VISTORIADOR",
          message,
        },
      });
  }
}
