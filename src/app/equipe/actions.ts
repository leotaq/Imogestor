"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { minPasswordLength, maxPasswordLength, newPasswordSchema, whatsappPhoneSchema } from "@/lib/credentials";
import { getDatabase } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { actionError, type ActionFeedback } from "@/lib/ticket-write";

const provider = z.object({
  name: z.string().trim().min(3).max(120),
  phone: whatsappPhoneSchema,
  password: newPasswordSchema,
});

export async function createProvider(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  await requireUser(["ADMIN", "GESTOR"]);
  const result = provider.safeParse(Object.fromEntries(form));
  if (!result.success) return { error: `Informe nome, telefone com DDD e uma senha de ${minPasswordLength} a ${maxPasswordLength} caracteres.` };
  const { password, ...account } = result.data;
  try {
    const saved = await getDatabase().user.createMany({
      data: { ...account, role: "PRESTADOR", passwordHash: await hashPassword(password) },
      skipDuplicates: true,
    });
    if (!saved.count) return { error: "Este WhatsApp já está vinculado a um prestador." };
    revalidatePath("/equipe");
    return { success: "Prestador habilitado para acessar o portal." };
  } catch (error) {
    return actionError(error);
  }
}
