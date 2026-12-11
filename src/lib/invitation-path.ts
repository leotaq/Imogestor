import { z } from "zod";

export const invitationIdSchema = z.uuid();

export function invitationDestination(value: unknown) {
  const id = invitationIdSchema.safeParse(value);
  return id.success ? `/convites/${id.data}` : "/";
}
