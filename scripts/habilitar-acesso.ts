import "dotenv/config";
import { z } from "zod";
import { createDatabaseClient } from "../src/lib/db";
import { emailSchema, minPasswordLength, maxPasswordLength, newPasswordSchema, whatsappPhoneSchema } from "../src/lib/credentials";
import { getNovabasePerson } from "../src/lib/novabase-catalog";
import { hashPassword } from "../src/lib/password";

const roles = ["ADMIN", "GESTOR", "SOLICITANTE", "PROPRIETARIO", "PRESTADOR"] as const;
const inputSchema = z.object({
  identifier: z.string(),
  role: z.enum(roles),
  personId: z.uuid().optional(),
  password: newPasswordSchema,
}).superRefine((value, context) => {
  if (!value.personId && value.role !== "ADMIN") {
    context.addIssue({ code: "custom", message: "Informe o UUID da pessoa para habilitar um acesso da equipe." });
  }
});

async function main() {
  const [identifier, role, personId] = process.argv.slice(2);
  const input = inputSchema.safeParse({ identifier, role, personId, password: process.env.NOVO_GESTOR_PASSWORD });
  if (!input.success) {
    throw new Error(`Informe e-mail ou WhatsApp, perfil e UUID da pessoa (opcional para ADMIN). Defina NOVO_GESTOR_PASSWORD com ${minPasswordLength} a ${maxPasswordLength} caracteres.`);
  }
  const isProvider = input.data.role === "PRESTADOR";
  const contact = (isProvider ? whatsappPhoneSchema : emailSchema).safeParse(input.data.identifier);
  if (!contact.success) throw new Error(isProvider ? "Informe um WhatsApp válido com DDD." : "Informe um e-mail válido.");
  const identity = isProvider ? { phone: contact.data } : { email: contact.data };

  const db = createDatabaseClient();
  try {
    const { role, personId, password } = input.data;
    const person = personId ? await getNovabasePerson(personId, db) : undefined;
    if (personId && !person?.active) throw new Error("A pessoa está indisponível ou inativa no novabase.");
    const conflict = await db.user.findFirst({
      where: { OR: [isProvider ? { role, ...identity } : identity, ...(personId ? [{ sourcePersonId: personId }] : [])] },
      select: { id: true },
    });
    if (conflict) throw new Error("Esse contato ou cadastro já está vinculado a uma conta.");
    await db.user.create({
      data: {
        ...identity, role, sourcePersonId: personId, passwordHash: await hashPassword(password),
        name: personId ? "Conta vinculada à equipe" : "Administração do Novo Gestor",
      },
    });
    console.info("Acesso habilitado no Novo Gestor.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao habilitar o acesso.");
  process.exitCode = 1;
});
