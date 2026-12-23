import { isExecutive } from "./roles";
import { z } from "zod";
import { addDays } from "./inspection-calendar";
import { parseSaoPauloDate } from "./tickets";
import type { ContractTask } from "@/generated/prisma/client";

export const stages = {
  received: "Recebida",
  drafting: "Em confecção",
  waiting: "Aguardando informações",
  review: "Aguardando conferência",
  correction: "Em correção",
  ready: "Pronto para assinatura",
  signing: "Aguardando assinatura",
  done: "Assinado e entregue",
  canceled: "Cancelado",
};
export type Stage = keyof typeof stages;
export const terminal = ["done", "canceled"];
export const visitLabels: Record<string, string> = {
  later: "Solicitar depois",
  waived: "Dispensada",
  linked: "Vinculada",
  optional: "Não prevista",
};
export const reasons = ["Contrato de ocupação", "Aditivo contratual", "Outros"];
export const subtypes = [
  "Alteração de inquilino",
  "Alteração de proprietário",
  "Alteração de garantia locatícia",
  "Alteração de valor",
  "Prorrogação de prazo",
  "Inclusão ou exclusão de participante",
  "Outros",
];
export const defaultConfig = {
  visit: 3,
  draft: 2,
  review: 1,
  holidays: [] as string[],
  extras: [] as string[],
  amendments: [] as string[],
};
const days = z.coerce.number().int().min(0).max(90);
export const validDate = z.string().refine((d) => !!parseSaoPauloDate(d));
const names = z.array(z.string().trim().min(1).max(80)).max(60);
export const configSchema = z
  .object({
    visit: days,
    draft: days,
    review: days,
    holidays: z.array(validDate).max(365),
    extras: names,
    amendments: names,
  })
  .refine((c) => c.draft >= c.review);
export type Config = typeof defaultConfig;
export function configOf(raw: unknown) {
  const result = configSchema.safeParse(raw);
  return result.success ? result.data : defaultConfig;
}
export function deadlines(delivery: string, c: Config) {
  const excluded = new Set(c.holidays);
  function prior(n: number) {
    let day = delivery;
    while (n > 0) {
      day = addDays(day, -1);
      if (
        ![0, 6].includes(new Date(day + "T12:00:00Z").getUTCDay()) &&
        !excluded.has(day)
      )
        n--;
    }
    return day;
  }
  return {
    visitDue: prior(c.visit),
    draftDue: prior(c.draft),
    reviewDue: prior(c.review),
  };
}
export const fmt = (day: string) => day.split("-").reverse().join("/");
export const protocol = (row: Pick<ContractTask, "number" | "createdAt">) =>
  "CT-" +
  new Intl.DateTimeFormat("pt-BR", {
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(row.createdAt) +
  "-" +
  String(row.number).padStart(4, "0");
export const due = (r: ContractTask) =>
  ["received", "drafting", "waiting", "correction"].includes(r.stage)
    ? r.draftDue
    : r.stage === "review"
      ? r.reviewDue
      : r.delivery;
export const stepLabel = (r: ContractTask) =>
  ["received", "drafting", "waiting", "correction"].includes(r.stage)
    ? "Confecção"
    : r.stage === "review"
      ? "Conferência"
      : "Assinatura e entrega";
export const transitions = {
  take: ["received", "drafting", "Assumir confecção", "writer"],
  ask: ["drafting correction", "waiting", "Pedir informações", "writer"],
  answer: ["waiting", "drafting", "Responder pendência", "requester"],
  submit: [
    "drafting correction",
    "review",
    "Enviar para conferência",
    "writer",
  ],
  correct: ["review", "correction", "Solicitar correção", "requester"],
  approve: ["review", "ready", "Aprovar para assinatura", "requester"],
  sign: ["ready", "signing", "Encaminhar para assinatura", "requester"],
  finish: ["signing", "done", "Confirmar assinatura e entrega", "requester"],
} as const;
export type Transition = keyof typeof transitions;
export function availableActions(
  r: ContractTask,
  user: { id: string; role: string },
) {
  return (Object.keys(transitions) as Transition[]).filter((key) => {
    const [from, , , who] = transitions[key];
    return (
      from.split(" ").includes(r.stage) &&
      (isExecutive(user.role) ||
        (who === "writer"
          ? user.role === "GESTOR_CONTRATOS" &&
            (key === "take" || r.managerId === user.id)
          : user.role === "GESTOR" && r.requesterId === user.id))
    );
  });
}
export const isRequester = (
  r: ContractTask,
  user: { id: string; role: string },
) =>
  isExecutive(user.role) ||
  (user.role === "GESTOR" && user.id === r.requesterId);
export function visitWarning(
  r: ContractTask,
  visit: { status: string; scheduledStart: Date | null } | undefined,
  today: string,
) {
  if (
    terminal.includes(r.stage) ||
    ["optional", "waived"].includes(r.visitPlan)
  )
    return "";
  if (visit && ["REALIZADA", "FINALIZADA"].includes(visit.status)) return "";
  if (visit?.status === "CANCELADA")
    return "Vistoria cancelada. Revise o vínculo.";
  if (
    visit?.scheduledStart &&
    visit.scheduledStart.getTime() >=
      parseSaoPauloDate(addDays(r.visitDue, 1))!.getTime()
  )
    return "Vistoria agendada após a data limite.";
  if (r.visitDue < today) return "Prazo da vistoria vencido.";
  if (!visit) return "Vistoria pendente de solicitação.";
  return visit.status === "AGENDADA" ? "" : "Vistoria sem horário.";
}
