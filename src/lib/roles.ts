import type { Role } from "@/generated/prisma/enums";

export const roleLabels: Record<Role, string> = {
  ADMIN: "Administrador",
  GESTOR: "Gestor de locações",
  GESTOR_PATRIMONIAL: "Gestor patrimonial",
  VISTORIADOR: "Vistoriador",
  GESTOR_CONTRATOS: "Gestor de contratos",
  ATENDENTE: "Atendente",
  SOLICITANTE: "Inquilino",
  PROPRIETARIO: "Proprietário",
  PRESTADOR: "Prestador",
};

export const roles = Object.keys(roleLabels) as Role[];
export const documentReviewRoles: readonly Role[] = ["ADMIN", "GESTOR"];
export const assignmentRoles: readonly Role[] = ["ADMIN", "GESTOR_PATRIMONIAL"];
export const managementRoles: readonly Role[] = [...documentReviewRoles, "GESTOR_PATRIMONIAL"];
export const internalRoles: readonly Role[] = [...managementRoles, "ATENDENTE"];
export const teamRoles: readonly Role[] = [...internalRoles, "VISTORIADOR", "GESTOR_CONTRATOS"];
export const contractRoles: readonly Role[] = ["ADMIN","GESTOR","GESTOR_CONTRATOS"];
export const inspectionRoles: readonly Role[] = [...managementRoles, "VISTORIADOR"];

// A conta mantém um cargo inicial para compatibilidade com cadastros antigos.
export function accountRoles(primary: Role, additional: readonly Role[] = []): Role[] {
  return [...new Set([primary, ...additional])];
}

export function resolveActiveRole(available: readonly Role[], requested: unknown, previous: unknown, primary: Role): Role {
  return available.find(role => role === requested) ?? available.find(role => role === previous) ?? primary;
}

export function roleScope(allowed: readonly Role[]) {
  return { OR: [{ role: { in: [...allowed] } }, { roles: { hasSome: [...allowed] } }] };
}

export function roleDestination(role: Role) {
  return role === "GESTOR_CONTRATOS" ? "/contratos" : role === "VISTORIADOR" ? "/vistorias" : internalRoles.includes(role) ? "/gestao" : "/ordens";
}

export const roleDescriptions: Record<Role, string> = {
  ADMIN: "Gerencia acessos e as operações da imobiliária.",
  GESTOR: "Conduz a locação, solicita vistorias e gerencia imóveis e ordens.",
  GESTOR_PATRIMONIAL: "Gerencia imóveis, prestadores e ordens da carteira compartilhada.",
  GESTOR_CONTRATOS: "Acessa apenas Contratos para acompanhar prazos e confeccionar documentos.",
  VISTORIADOR: "Agenda visitas atribuídas e informa a realização no SAMI.",
  ATENDENTE: "Abre solicitações, acompanha ordens e anexa arquivos às que registrou.",
  SOLICITANTE: "Acompanha ordens vinculadas à sua conta e pode confirmar o pagamento.",
  PROPRIETARIO: "Acompanha as ordens vinculadas aos seus imóveis.",
  PRESTADOR: "Recebe convites, envia orçamentos e acompanha os serviços atribuídos.",
};
