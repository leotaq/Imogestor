import { isExecutive } from "./roles";
export function canReversePayment(user: { id: string; role: string }, managerId?: string | null) {
  return isExecutive(user.role) || (user.role === "GESTOR_PATRIMONIAL" && user.id === managerId);
}
