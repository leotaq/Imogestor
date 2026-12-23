import type { Role } from "@/generated/prisma/enums";

export const roleLabels: Record<Role, string> = {
  ADMIN: "Administrador do sistema",
  ADMIN_EMPRESA: "Administrador",
  GERENCIA: "Gerência",
  RH: "RH",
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
export const executives: readonly Role[] = [
  "ADMIN",
  "ADMIN_EMPRESA",
  "GERENCIA",
];
export const personnelRoles: readonly Role[] = [...executives, "RH"];
export const isExecutive = (role: string) => executives.some((r) => r === role);
export const documentReviewRoles: readonly Role[] = [...executives, "GESTOR"];
export const assignmentRoles: readonly Role[] = [
  ...executives,
  "GESTOR_PATRIMONIAL",
];
export const managementRoles: readonly Role[] = [
  ...documentReviewRoles,
  "GESTOR_PATRIMONIAL",
];
export const internalRoles: readonly Role[] = [...managementRoles, "ATENDENTE"];
export const teamRoles: readonly Role[] = [
  ...internalRoles,
  "RH",
  "VISTORIADOR",
  "GESTOR_CONTRATOS",
];
export const contractRoles: readonly Role[] = [
  ...documentReviewRoles,
  "GESTOR_CONTRATOS",
];
export const inspectionRoles: readonly Role[] = [
  ...managementRoles,
  "RH",
  "VISTORIADOR",
];

// A conta mantém um cargo inicial para compatibilidade com cadastros antigos.
export function accountRoles(
  primary: Role,
  additional: readonly Role[] = [],
): Role[] {
  return [...new Set([primary, ...additional])];
}

export function resolveActiveRole(
  available: readonly Role[],
  requested: unknown,
  previous: unknown,
  primary: Role,
): Role {
  return (
    available.find((role) => role === requested) ??
    available.find((role) => role === previous) ??
    primary
  );
}

export function roleScope(allowed: readonly Role[]) {
  return {
    OR: [{ role: { in: [...allowed] } }, { roles: { hasSome: [...allowed] } }],
  };
}

export function roleDestination(role: Role) {
  return role === "GESTOR_CONTRATOS"
    ? "/contratos"
    : role === "VISTORIADOR"
      ? "/vistorias"
      : role === "RH" || internalRoles.includes(role)
        ? "/gestao"
        : "/ordens";
}

export const roleDescriptions: Record<Role, string> = {
  ADMIN: "Acesso técnico protegido e controle completo do sistema.",
  ADMIN_EMPRESA:
    "Administra a empresa, as equipes e toda a operação, incluindo o financeiro.",
  GERENCIA: "Acompanha e gerencia toda a operação e o financeiro.",
  RH: "Gerencia a equipe e acompanha a operação sem valores ou documentos financeiros.",
  GESTOR: "Conduz a locação, solicita vistorias e gerencia imóveis e ordens.",
  GESTOR_PATRIMONIAL:
    "Gerencia imóveis, prestadores e ordens da carteira compartilhada.",
  GESTOR_CONTRATOS:
    "Acessa apenas Contratos para acompanhar prazos e confeccionar documentos.",
  VISTORIADOR: "Agenda visitas atribuídas e informa a realização no SAMI.",
  ATENDENTE:
    "Abre solicitações, acompanha ordens e anexa arquivos às que registrou.",
  SOLICITANTE:
    "Acompanha ordens vinculadas à sua conta e pode confirmar o pagamento.",
  PROPRIETARIO: "Acompanha as ordens vinculadas aos seus imóveis.",
  PRESTADOR:
    "Recebe convites, envia orçamentos e acompanha os serviços atribuídos.",
};

export const inspectionManagers: readonly Role[] = [...managementRoles, "RH"];
export function allowedGrants(actor: Role, self = false) {
  if (actor === "ADMIN") return roles.filter((r) => self || r !== "ADMIN");
  if (actor === "RH")
    return roles.filter(
      (r) =>
        !isExecutive(r) &&
        r !== "RH" &&
        r !== "PROPRIETARIO" &&
        r !== "SOLICITANTE",
    );
  return isExecutive(actor) ? roles.filter((r) => r !== "ADMIN") : [];
}
export function protectedAccount(actor: Role, assigned: readonly Role[]) {
  return (
    (assigned.includes("ADMIN") && actor !== "ADMIN") ||
    (actor === "RH" && assigned.some((r) => personnelRoles.includes(r)))
  );
}
