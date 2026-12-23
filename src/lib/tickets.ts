import type { TicketStatus } from "@/generated/prisma/enums";

export const statuses = {
  NOVO_CHAMADO: "Novo chamado",
  EM_COTACAO: "Em cotação",
  AGUARDANDO_APROVACAO: "Aguardando aprovação",
  APROVADO_AGENDAMENTO: "Aprovado · Agendamento",
  EM_EXECUCAO: "Em execução",
  CONCLUIDO_VALIDACAO: "Terminado · aguardando pagamento",
  FINALIZADO: "Finalizado",
  CANCELADO: "Cancelado",
} satisfies Record<TicketStatus, string>;

export function statusLabel({ status, ownerCompleted, paid, covered }: {
  covered?:boolean; status: TicketStatus; ownerCompleted: boolean; paid: boolean;
}) {
  if (covered) {
    if (status==="APROVADO_AGENDAMENTO") return "Garantia · Agendamento";
    if (status==="EM_EXECUCAO") return "Em execução · Garantia";
    if (status==="CONCLUIDO_VALIDACAO") return "Garantia · Aguardando validação";
    if (status==="FINALIZADO") return "Finalizado · em garantia";
  }
  if (status !== "FINALIZADO") return statuses[status];
  if (ownerCompleted) return "Finalizado · pelo proprietário";
  return paid ? "Finalizado · pago" : statuses[status];
}

export const categories = {
  HIDRAULICA: "Hidráulica", ELETRICA: "Elétrica", PINTURA: "Pintura",
  ESTRUTURAL: "Estrutural", ELETRODOMESTICOS: "Eletrodomésticos", OUTROS: "Outros",
};

export const urgencies = { BAIXA: "Baixa", MEDIA: "Média", ALTA: "Alta", EMERGENCIAL: "Emergencial" };
export const responsibilities = { PROPRIETARIO: "Proprietário", INQUILINO: "Inquilino", CONDOMINIO: "Condomínio" };
export const requesterTypes = { PROPRIETARIO: "Proprietário", INQUILINO: "Inquilino" };
export const paymentDocuments = {
  SEM_DOCUMENTO: "Não precisa de nota ou recibo",
  NOTA_FISCAL: "Nota fiscal",
  RECIBO: "Recibo",
};
export const mediaStages = { ABERTURA: "Abertura", ORCAMENTO: "Orçamento", EXECUCAO_ANTES: "Antes da execução", EXECUCAO_DEPOIS: "Depois da execução" };
export const slaHours = { BAIXA: 120, MEDIA: 72, ALTA: 24, EMERGENCIAL: 4 };
export const closedStatuses: TicketStatus[] = ["FINALIZADO", "CANCELADO"];

export const queues = {
  abertas: "Ordens abertas", atrasadas: "Atrasadas", pendentes: "Serviços pendentes",
  hoje: "Vencem hoje", urgentes: "Alta ou emergencial",
};

export const nextStatus: Partial<Record<TicketStatus, TicketStatus>> = {
  NOVO_CHAMADO: "EM_COTACAO",
  EM_COTACAO: "AGUARDANDO_APROVACAO",
  AGUARDANDO_APROVACAO: "APROVADO_AGENDAMENTO",
  APROVADO_AGENDAMENTO: "EM_EXECUCAO",
  EM_EXECUCAO: "CONCLUIDO_VALIDACAO",
  CONCLUIDO_VALIDACAO: "FINALIZADO",
};

export const statusTones: Record<TicketStatus, string> = {
  NOVO_CHAMADO: "bg-sky-50 text-sky-800",
  EM_COTACAO: "bg-violet-50 text-violet-800",
  AGUARDANDO_APROVACAO: "bg-amber-50 text-amber-900",
  APROVADO_AGENDAMENTO: "bg-indigo-50 text-indigo-800",
  EM_EXECUCAO: "bg-orange-50 text-orange-900",
  CONCLUIDO_VALIDACAO: "bg-teal-50 text-teal-800",
  FINALIZADO: "bg-emerald-50 text-emerald-900",
  CANCELADO: "bg-zinc-100 text-zinc-700",
};

const saoPaulo = "America/Sao_Paulo";
export function saoPauloDateInput(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: saoPaulo }).format(date);
}

export function parseSaoPauloDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00-03:00`);
  return Number.isFinite(date.getTime()) && saoPauloDateInput(date) === value ? date : null;
}

export const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: saoPaulo,
});
export const shortDate = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit", month: "short", timeZone: saoPaulo,
});
export const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function propertyAddress(address: string, city?: string | null, state?: string | null) {
  const locality = [city, state].filter(Boolean).join("/");
  if (!locality) return address;
  const normalized = (value: string) => value.toLocaleLowerCase("pt-BR").trim();
  if (normalized(address.split(",").at(-1) ?? "") === normalized(locality)) return address;
  return [address, locality].filter(Boolean).join(", ");
}

export function saoPauloParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: saoPaulo, year: "numeric", month: "2-digit",
  }).formatToParts(date);
  return {
    year: Number(parts.find(({ type }) => type === "year")?.value),
    month: Number(parts.find(({ type }) => type === "month")?.value),
  };
}
