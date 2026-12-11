"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/access";
import { emailSchema, maxPasswordLength, newPasswordSchema, whatsappPhoneSchema } from "@/lib/credentials";
import { getDatabase } from "@/lib/db";
import { getNovabasePerson } from "@/lib/novabase-catalog";
import { hashPassword } from "@/lib/password";
import { managementRoles } from "@/lib/roles";
import type { ActionFeedback } from "@/lib/ticket-write";

const roleValues = ["ADMIN", "GESTOR", "SOLICITANTE", "PROPRIETARIO", "PRESTADOR"] as const;
const rawAccountSchema = z.object({
  name: z.string().trim().max(120),
  email: z.string().trim().max(254),
  phone: z.string().trim().max(40),
  role: z.enum(roleValues),
  active: z.enum(["true", "false"]).transform((value) => value === "true"),
  sourcePersonId: z.string().trim().max(36),
  password: z.string().max(maxPasswordLength),
});

type AccountInput = {
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  active: boolean;
  sourcePersonId: string | null;
  password: string | null;
};

class UserManagementError extends Error {}

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseAccount(form: FormData, requirePassword: boolean, allowLinkedNameToBeEmpty = false): { data: AccountInput } | { error: string } {
  const activeValue = field(form, "active");
  if (!activeValue) return { error: "Selecione se o acesso ficará ativo ou desativado." };
  const parsed = rawAccountSchema.safeParse({
    name: field(form, "name"),
    email: field(form, "email"),
    phone: field(form, "phone"),
    role: field(form, "role"),
    active: activeValue,
    sourcePersonId: field(form, "sourcePersonId"),
    password: field(form, "password"),
  });
  if (!parsed.success) return { error: "Confira os dados informados e tente novamente." };

  const email = parsed.data.email ? emailSchema.safeParse(parsed.data.email) : null;
  if (email && !email.success) return { error: "Informe um e-mail válido." };
  const phone = parsed.data.phone ? whatsappPhoneSchema.safeParse(parsed.data.phone) : null;
  if (phone && !phone.success) return { error: "Informe um WhatsApp válido com DDD." };
  if (parsed.data.role === "PRESTADOR" && !phone) return { error: "Para prestadores, informe o WhatsApp com DDD." };
  if (parsed.data.role !== "PRESTADOR" && !email) return { error: "Para este perfil, informe um e-mail válido." };

  const password = parsed.data.password ? newPasswordSchema.safeParse(parsed.data.password) : null;
  if (requirePassword && !password) return { error: "Informe uma senha inicial com pelo menos 4 caracteres." };
  if (password && !password.success) return { error: "A senha deve ter de 4 a 128 caracteres." };

  let sourcePersonId: string | null = null;
  if (parsed.data.sourcePersonId) {
    const personId = z.uuid().safeParse(parsed.data.sourcePersonId);
    if (!personId.success) return { error: "A pessoa vinculada é inválida. Atualize a página e tente novamente." };
    sourcePersonId = personId.data;
  }
  if ((!allowLinkedNameToBeEmpty || !sourcePersonId) && parsed.data.name.length < 3) {
    return { error: "Informe o nome completo ou vincule uma pessoa do novabase." };
  }

  return {
    data: {
      name: parsed.data.name,
      email: email?.success ? email.data : null,
      phone: phone?.success ? phone.data : null,
      role: parsed.data.role,
      active: parsed.data.active,
      sourcePersonId,
      password: password?.success ? password.data : null,
    },
  };
}

function isManagementRole(role: Role) {
  return role === "ADMIN" || role === "GESTOR";
}

function knownDatabaseCode(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error)) return "";
  return String(error.code);
}

function feedbackFor(error: unknown, operation: string): ActionFeedback {
  if (error instanceof UserManagementError) return { error: error.message };
  if (knownDatabaseCode(error) === "P2002") {
    return { error: "Este e-mail, WhatsApp ou pessoa do novabase já está vinculado a uma conta." };
  }
  if (knownDatabaseCode(error) === "P2034") {
    return { error: "A conta mudou durante esta operação. Atualize a página e tente novamente." };
  }
  console.error("Falha ao gerenciar usuários.", error);
  return { error: "Não foi possível " + operation + ". Tente novamente." };
}

function refreshUserPages() {
  revalidatePath("/usuarios");
  revalidatePath("/equipe");
  revalidatePath("/ordens");
  revalidatePath("/gestao");
}

function assertCanEdit(actor: { id: string; role: Role }, target: { id: string; role: Role }, nextRole: Role, nextActive: boolean, currentActive: boolean) {
  if (actor.id === target.id && (nextRole !== target.role || nextActive !== currentActive)) {
    throw new UserManagementError("Você não pode alterar o próprio perfil ou desativar o próprio acesso.");
  }
  if (actor.role !== "ADMIN" && actor.id !== target.id && (isManagementRole(target.role) || isManagementRole(nextRole))) {
    throw new UserManagementError("Somente um administrador pode alterar acessos de administradores e gestores.");
  }
}

async function keepAnActiveAdmin(tx: Prisma.TransactionClient, target: { role: Role; active: boolean }, nextRole: Role, nextActive: boolean) {
  if (target.role !== "ADMIN" || !target.active || (nextRole === "ADMIN" && nextActive)) return;
  const activeAdmins = await tx.user.count({ where: { role: "ADMIN", active: true } });
  if (activeAdmins <= 1) throw new UserManagementError("Mantenha pelo menos um administrador ativo no sistema.");
}

export async function createUser(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const actor = await requireUser(managementRoles);
  const parsed = parseAccount(form, true, true);
  if ("error" in parsed) return parsed;
  const account = parsed.data;
  if (actor.role !== "ADMIN" && isManagementRole(account.role)) {
    return { error: "Somente um administrador pode criar contas de administrador ou gestor." };
  }

  try {
    const person = account.sourcePersonId ? await getNovabasePerson(account.sourcePersonId) : null;
    if (account.sourcePersonId && !person?.active) {
      throw new UserManagementError("Selecione uma pessoa ativa no novabase.");
    }
    await getDatabase().user.create({
      data: {
        name: person?.name ?? account.name,
        email: account.email,
        phone: account.phone,
        role: account.role,
        active: true,
        sourcePersonId: account.sourcePersonId,
        passwordHash: await hashPassword(account.password!),
      },
      select: { id: true },
    });
    refreshUserPages();
    return { success: "Acesso criado." };
  } catch (error) {
    return feedbackFor(error, "criar o acesso");
  }
}

export async function updateUser(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const actor = await requireUser(managementRoles);
  const id = field(form, "id");
  if (!id) return { error: "Usuário inválido." };
  const parsed = parseAccount(form, false);
  if ("error" in parsed) return parsed;
  const account = parsed.data;
  const passwordHash = account.password ? await hashPassword(account.password) : undefined;
  const db = getDatabase();

  try {
    await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { id: true, name: true, role: true, active: true, sourcePersonId: true },
      });
      if (!target) throw new UserManagementError("Usuário não encontrado.");
      assertCanEdit(actor, target, account.role, account.active, target.active);
      await keepAnActiveAdmin(tx, target, account.role, account.active);

      if (target.sourcePersonId && account.active && !target.active) {
        const person = await getNovabasePerson(target.sourcePersonId, tx);
        if (!person?.active) throw new UserManagementError("Reative a pessoa no novabase antes de reativar este acesso.");
      }

      await tx.user.update({
        where: { id },
        data: {
          name: target.sourcePersonId ? target.name : account.name,
          email: account.email,
          phone: account.phone,
          role: account.role,
          active: account.active,
          ...(passwordHash ? { passwordHash } : {}),
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    refreshUserPages();
    return { success: "Acesso atualizado." };
  } catch (error) {
    return feedbackFor(error, "atualizar o acesso");
  }
}

export async function deleteUser(_: ActionFeedback, form: FormData): Promise<ActionFeedback> {
  const actor = await requireUser(managementRoles);
  const id = field(form, "id");
  if (!id) return { error: "Usuário inválido." };
  const db = getDatabase();

  try {
    await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          role: true,
          active: true,
          _count: {
            select: {
              ownedProperties: true,
              rentedProperties: true,
              requestedTickets: true,
              assignedTickets: true,
              quotes: true,
              quoteInvites: true,
              media: true,
              logs: true,
            },
          },
        },
      });
      if (!target) throw new UserManagementError("Usuário não encontrado.");
      if (actor.id === target.id) throw new UserManagementError("Você não pode excluir o próprio acesso.");
      if (actor.role !== "ADMIN" && isManagementRole(target.role)) {
        throw new UserManagementError("Somente um administrador pode excluir acessos de administradores e gestores.");
      }
      if (target.role === "ADMIN" && target.active) {
        const activeAdmins = await tx.user.count({ where: { role: "ADMIN", active: true } });
        if (activeAdmins <= 1) throw new UserManagementError("Mantenha pelo menos um administrador ativo no sistema.");
      }
      if (Object.values(target._count).some((count) => count > 0)) {
        throw new UserManagementError("Este usuário tem ordens ou histórico vinculado. Desative o acesso para preservar os registros.");
      }
      await tx.user.delete({ where: { id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    refreshUserPages();
    return { success: "Acesso excluído." };
  } catch (error) {
    return feedbackFor(error, "excluir o acesso");
  }
}
