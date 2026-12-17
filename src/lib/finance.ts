import type { Prisma } from "@/generated/prisma/client";

export const received = "Documento financeiro recebido";
export const reopened = "Documento financeiro pendente";
export const submitted = "Documento financeiro enviado";
export const documentLimit = 4 * 1024 * 1024;
export const documentLog = { action: { in: [received, reopened, submitted] }, isInternal: true };

export function paymentGroup(paid: Date | null, status: string): "pagos" | "pendentes" | "previstos" {
  if (paid) return "pagos";
  return status === "CONCLUIDO_VALIDACAO" ? "pendentes" : "previstos";
}

export function providerDocumentScope(providerId: string): Prisma.TicketWhereInput {
  return {
    deletedAt: null, assignedProviderId: providerId,
    status: { in: ["APROVADO_AGENDAMENTO", "EM_EXECUCAO", "CONCLUIDO_VALIDACAO", "FINALIZADO"] },
    paymentDocument: { in: ["NOTA_FISCAL", "RECIBO"] },
    quotes: { some: { providerId, status: "APROVADO" } },
  };
}

export const fileSelection = {
  id: true, createdAt: true, mime: true, sizeBytes: true, kind: true,
} satisfies Prisma.FinancialDocumentSelect;
