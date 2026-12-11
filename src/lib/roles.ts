import type { Role } from "@/generated/prisma/enums";

export const roleLabels: Record<Role, string> = {
  ADMIN: "Administrador",
  GESTOR: "Gestor",
  SOLICITANTE: "Solicitante",
  PROPRIETARIO: "Proprietário",
  PRESTADOR: "Prestador",
};

export const managementRoles: readonly Role[] = ["ADMIN", "GESTOR"];
