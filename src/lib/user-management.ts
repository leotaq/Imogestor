import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import {
  emailSchema,
  maxPasswordLength,
  minPasswordLength,
  newPasswordSchema,
  usernameSchema,
  whatsappPhoneSchema,
} from "@/lib/credentials";
import { getNovabasePerson } from "@/lib/novabase-catalog";
import { hashPassword } from "@/lib/password";
import {
  allowedGrants,
  personnelRoles,
  protectedAccount,
  accountRoles,
  roles,
} from "@/lib/roles";

export const userLinks = {
  ownedProperties: true,
  rentedProperties: true,
  requestedTickets: true,
  assignedTickets: true,
  quotes: true,
  quoteInvites: true,
  media: true,
  logs: true,
  documents: true,
  requestedInspections: true,
  assignedInspections: true,
  inspectionReports: true,
  inspectionPhotos: true,
  inspectionEvents: true,
  inspectionNotices: true,
  sentInspectionNotices: true,
} as const;

export function hasHistory(counts: Record<keyof typeof userLinks, number>) {
  return Object.values(counts).some((count) => count > 0);
}

export class AccountError extends Error {}

const targetFields = {
  id: z.string().trim().min(1).max(100),
  version: z.string().regex(/^\d+$/).transform(Number),
};
const accountFields = {
  name: z.string().trim().max(120).default(""),
  role: z.enum(roles),
  phone: z.string().trim().max(40).default(""),
  username: z.string().trim().default(""),
  email: z.string().trim().max(254).default(""),
  password: z.string().default(""),
};
const command = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("create"),
    ...accountFields,
    personId: z.union([z.uuid(), z.literal("")]).default(""),
  }),
  z.object({ intent: z.literal("edit"), ...targetFields, ...accountFields }),
  z.object({ intent: z.literal("delete"), ...targetFields }),
  z.object({ intent: z.literal("activate"), ...targetFields }),
  z.object({ intent: z.literal("deactivate"), ...targetFields }),
]);

export async function parseUserChange(form: FormData, actorRole?: Role) {
  const result = command.safeParse(Object.fromEntries(form));
  if (!result.success)
    throw new AccountError("Confira os dados e tente novamente.");
  const data = result.data;
  if (data.intent !== "edit" && data.intent !== "create") return data;

  if (actorRole === "RH" && data.password)
    throw new AccountError("O RH não pode definir senhas.");
  const selected = form.getAll("roles");
  const parsedRoles = z
    .array(z.enum(roles))
    .max(roles.length)
    .safeParse(selected);
  if (!parsedRoles.success)
    throw new AccountError("Confira os cargos selecionados.");
  const assigned = accountRoles(data.role, parsedRoles.data);
  const provider = assigned.includes("PRESTADOR");
  const email = data.email ? emailSchema.safeParse(data.email) : null;
  const phone = data.phone ? whatsappPhoneSchema.safeParse(data.phone) : null;
  const username = data.username
    ? usernameSchema.safeParse(data.username)
    : null;
  if (username && !username.success)
    throw new AccountError(
      "Use de 3 a 40 caracteres no usuário. Comece com uma letra e use apenas letras sem acento, números, ponto, hífen ou sublinhado.",
    );
  if (!provider && !username && !phone && !email)
    throw new AccountError(
      "Informe pelo menos um nome de usuário, e-mail ou telefone com DDD.",
    );
  if (email && !email.success)
    throw new AccountError("Informe um e-mail válido.");
  if ((provider && !phone) || (phone && !phone.success))
    throw new AccountError("Informe um WhatsApp válido com DDD.");
  if (
    ((data.intent === "create" && actorRole !== "RH") || data.password) &&
    !newPasswordSchema.safeParse(data.password).success
  ) {
    throw new AccountError(
      `A senha deve ter de ${minPasswordLength} a ${maxPasswordLength} caracteres.`,
    );
  }

  const account = {
    name: data.name,
    username: username?.data ?? null,
    role: data.role,
    roles: assigned,
    phone: phone?.data ?? null,
    email: email?.data ?? null,
  };
  if (data.intent === "create") {
    return {
      intent: data.intent,
      account,
      personId: data.personId || null,
      passwordHash:
        actorRole === "RH" ? "pending" : await hashPassword(data.password),
    };
  }
  return {
    intent: data.intent,
    id: data.id,
    version: data.version,
    account,
    passwordHash: data.password ? await hashPassword(data.password) : undefined,
  };
}

type Change = Awaited<ReturnType<typeof parseUserChange>>;
type Actor = { id: string; role: Role };

function checkName(name: string) {
  if (name.length < 3) throw new AccountError("Informe o nome completo.");
  return name;
}

export async function applyUserChange(
  tx: Prisma.TransactionClient,
  actor: Actor,
  change: Change,
) {
  // A ordem dos bloqueios evita impasses entre dois administradores. O bloqueio
  // também impede a criação de um vínculo entre a contagem e a exclusão.
  const targetId = change.intent === "create" ? actor.id : change.id;
  const rows = await tx.$queryRaw<
    {
      id: string;
      role: Role;
      roles: Role[];
      active: boolean;
      sourcePersonId: string | null;
    }[]
  >`
    SELECT id, role::text AS role, roles::text[] AS roles, active, "sourcePersonId" FROM novo_gestor."User"
    WHERE id IN (${actor.id}, ${targetId}) ORDER BY id FOR UPDATE
  `;
  const current = rows.find((row) => row.id === actor.id);
  if (
    !current?.active ||
    !accountRoles(current.role, current.roles).includes(actor.role) ||
    !personnelRoles.includes(actor.role) ||
    (current.sourcePersonId &&
      !(await getNovabasePerson(current.sourcePersonId, tx))?.active)
  ) {
    throw new AccountError("Seu acesso à gestão mudou. Entre novamente.");
  }
  const self = change.intent !== "create" && actor.id === targetId;
  const hr = actor.role === "RH";
  if (change.intent === "create" || change.intent === "edit") {
    const grants = accountRoles(change.account.role, change.account.roles);
    if (grants.some((r) => !allowedGrants(actor.role, self).includes(r)))
      throw new AccountError("Você não pode conceder esse cargo.");
    if (grants.includes("RH") && grants.length > 1 && !grants.includes("ADMIN"))
      throw new AccountError(
        "Use uma conta exclusiva para RH para manter a restrição financeira.",
      );
  }
  if (change.intent === "create") {
    const { account, personId, passwordHash } = change;
    const person = personId ? await getNovabasePerson(personId, tx) : null;
    if (personId && !person?.active)
      throw new AccountError("Escolha uma pessoa ativa da equipe.");
    await tx.user.create({
      data: {
        ...account,
        name: person?.name ?? checkName(account.name),
        sourcePersonId: personId,
        passwordHash: hr ? "pending" : passwordHash,
        active: !hr,
      },
      select: { id: true },
    });
    return hr
      ? "Cadastro inativo. A administração ou gerência deve definir a senha e ativar o acesso."
      : "Usuário cadastrado.";
  }

  const target = await tx.user.findUnique({
    where: { id: targetId },
    select: {
      passwordHash: true,
      role: true,
      roles: true,
      active: true,
      username: true,
      email: true,
      phone: true,
      sourcePersonId: true,
      sessionVersion: true,
      _count: { select: userLinks },
    },
  });
  if (!target || target.sessionVersion !== change.version) {
    throw new AccountError(
      "O acesso mudou. Atualize a página antes de continuar.",
    );
  }
  if (protectedAccount(actor.role, accountRoles(target.role, target.roles)))
    throw new AccountError("Conta protegida.");
  if (
    hr &&
    (change.intent === "activate" ||
      change.intent === "delete" ||
      (change.intent === "edit" && change.passwordHash))
  )
    throw new AccountError("Ação reservada à administração ou gerência.");
  if (change.intent === "activate" && target.passwordHash === "pending")
    throw new AccountError(
      "Edite o usuário e defina a senha antes de reativar.",
    );
  // A sessão administrativa ativa nunca pode remover ou rebaixar a si mesma.
  const sameRoles =
    change.intent === "edit" &&
    change.account.role === target.role &&
    [...accountRoles(target.role, target.roles)].sort().join(",") ===
      [...change.account.roles].sort().join(",");
  if (hr && change.intent === "edit" && !sameRoles && target.active)
    throw new AccountError(
      "Desative o acesso antes de mudar os cargos. A gerência deve reativá-lo.",
    );
  const safeSelfEdit =
    actor.role === "ADMIN" &&
    change.intent === "edit" &&
    change.account.role === target.role &&
    change.account.roles.includes("ADMIN");
  if (self && (change.intent !== "edit" || (!sameRoles && !safeSelfEdit))) {
    throw new AccountError(
      "Você não pode excluir, desativar ou trocar o perfil da própria conta.",
    );
  }

  const where = { id: targetId };
  if (change.intent === "delete") {
    if (hasHistory(target._count))
      throw new AccountError(
        "Há registros vinculados a esta conta. Desative o acesso para preservar o histórico.",
      );
    await tx.user.delete({ where, select: { id: true } });
    return "Usuário excluído.";
  }
  if (change.intent === "edit") {
    const { account, passwordHash } = change;
    const changedLogin =
      passwordHash ||
      (!sameRoles && !safeSelfEdit) ||
      target.email !== account.email ||
      target.username !== account.username ||
      target.phone !== account.phone;
    await tx.user.update({
      where,
      select: { id: true },
      data: {
        name: target.sourcePersonId ? undefined : checkName(account.name),
        role: account.role,
        roles: account.roles,
        username: account.username,
        email: account.email,
        phone: account.phone,
        passwordHash,
        sessionVersion: changedLogin ? { increment: 1 } : undefined,
      },
    });
    return "Alterações salvas.";
  }

  const active = change.intent === "activate";
  if (
    active &&
    target.sourcePersonId &&
    !(await getNovabasePerson(target.sourcePersonId, tx))?.active
  ) {
    throw new AccountError(
      "Reative o cadastro da pessoa na equipe antes de liberar o acesso.",
    );
  }
  await tx.user.update({
    where,
    data: { active, sessionVersion: { increment: 1 } },
    select: { id: true },
  });
  return active ? "Acesso reativado." : "Acesso desativado.";
}
