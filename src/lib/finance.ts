export const received = "Documento financeiro recebido";
export const reopened = "Documento financeiro pendente";
export const documentLog = { action: { in: [received, reopened] }, isInternal: true };

export function paymentGroup(paid: Date | null, status: string): "pagos" | "pendentes" | "previstos" {
  if (paid) return "pagos";
  return status === "CONCLUIDO_VALIDACAO" ? "pendentes" : "previstos";
}
