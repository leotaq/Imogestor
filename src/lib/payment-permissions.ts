export function canReversePayment(user: { id: string; role: string }, managerId?: string | null) {
  return user.role === "ADMIN" || (user.role === "GESTOR_PATRIMONIAL" && user.id === managerId);
}
