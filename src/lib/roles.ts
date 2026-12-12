import type { Role } from "@/generated/prisma/enums";

export const roleLabels: Record<Role, string> = {
  ADMIN: "Administrador",
  GESTOR: "Gestor de locações",
  ATENDENTE: "Atendente",
  SOLICITANTE: "Solicitante",
  PROPRIETARIO: "Proprietário",
  PRESTADOR: "Prestador",
};

export const managementRoles: readonly Role[] = ["ADMIN", "GESTOR"];
export const internalRoles: readonly Role[] = [...managementRoles, "ATENDENTE"];

export const roles = Object.keys(roleLabels) as Role[];

export const roleDescriptions: Record<Role, string> = {
  ADMIN: "Gerencia usuários, imóveis, ordens de serviço e cotações.",
  GESTOR: "Abre e conduz as ordens da imobiliária, gerencia imóveis e solicita cotações.",
  ATENDENTE: "Abre solicitações, acompanha todas as ordens e anexa arquivos às que registrou.",
  SOLICITANTE: "Acompanha ordens vinculadas à sua conta e pode confirmar o pagamento.",
  PROPRIETARIO: "Acompanha as ordens vinculadas aos seus imóveis.",
  PRESTADOR: "Recebe convites, envia orçamentos e acompanha os serviços atribuídos.",
};
