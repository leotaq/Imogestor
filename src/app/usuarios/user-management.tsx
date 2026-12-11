"use client";

import { useActionState } from "react";
import type { Role } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { maxPasswordLength, minPasswordLength } from "@/lib/credentials";
import { roleLabels } from "@/lib/roles";
import { createUser, deleteUser, updateUser } from "./actions";

const roles: Role[] = ["ADMIN", "GESTOR", "SOLICITANTE", "PROPRIETARIO", "PRESTADOR"];
const managementRoles = ["ADMIN", "GESTOR"] as const;

type AccountRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  active: boolean;
  sourcePersonId: string | null;
  sourcePersonActive: boolean | null;
  _count: {
    ownedProperties: number;
    rentedProperties: number;
    requestedTickets: number;
    assignedTickets: number;
    quotes: number;
    quoteInvites: number;
    media: number;
    logs: number;
  };
};

type PersonOption = { id: string; name: string; role: string };
type Props = { accounts: AccountRow[]; people: PersonOption[]; actorId: string; actorRole: Role };

function rolesFor(actorRole: Role) {
  return actorRole === "ADMIN" ? roles : roles.filter((role) => !managementRoles.includes(role as "ADMIN" | "GESTOR"));
}

function Feedback({ state }: { state: { error?: string; success?: string } }) {
  return <>
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-primary">{state.success}</p>}
  </>;
}

function RoleSelect({ name, defaultValue, allowedRoles, disabled }: {
  name: string;
  defaultValue: Role;
  allowedRoles: Role[];
  disabled?: boolean;
}) {
  const options = allowedRoles.includes(defaultValue) ? allowedRoles : [defaultValue, ...allowedRoles];
  return <>
    <select
      name={name}
      defaultValue={defaultValue}
      disabled={disabled}
      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60"
    >
      {options.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
    </select>
    {disabled && <input type="hidden" name={name} value={defaultValue} />}
  </>;
}

function CreateAccount({ actorRole, people }: { actorRole: Role; people: PersonOption[] }) {
  const [state, action, pending] = useActionState(createUser, {});
  const allowedRoles = rolesFor(actorRole);
  return (
    <details className="mb-6 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <summary className="cursor-pointer font-semibold">Adicionar usuário</summary>
      <form action={action} className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Nome completo
          <Input name="name" autoComplete="name" maxLength={120} placeholder="Necessário para uma conta sem vínculo" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Perfil
          <RoleSelect name="role" defaultValue="SOLICITANTE" allowedRoles={allowedRoles} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          E-mail
          <Input name="email" type="email" autoComplete="email" maxLength={254} />
          <span className="text-xs font-normal text-muted-foreground">Obrigatório para todos os perfis, exceto prestador.</span>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          WhatsApp
          <Input name="phone" type="tel" autoComplete="tel" placeholder="(51) 99999-9999" maxLength={40} />
          <span className="text-xs font-normal text-muted-foreground">Obrigatório para prestadores; opcional nos demais perfis.</span>
        </label>
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
          Vincular a uma pessoa ativa do novabase (opcional)
          <select
            name="sourcePersonId"
            defaultValue=""
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <option value="">Conta independente</option>
            {people.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.role}</option>)}
          </select>
          <span className="text-xs font-normal text-muted-foreground">A seleção vincula o acesso, sem editar o cadastro compartilhado.</span>
        </label>
        <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
          Senha inicial
          <Input name="password" type="password" autoComplete="new-password" required minLength={minPasswordLength} maxLength={maxPasswordLength} />
          <span className="text-xs font-normal text-muted-foreground">De {minPasswordLength} a {maxPasswordLength} caracteres.</span>
        </label>
        <input type="hidden" name="active" value="true" />
        <div className="sm:col-span-2">
          <Button type="submit" disabled={pending}>{pending ? "Criando…" : "Criar acesso"}</Button>
        </div>
        <div className="sm:col-span-2"><Feedback state={state} /></div>
      </form>
    </details>
  );
}

function UserCard({ account, actorId, actorRole }: { account: AccountRow; actorId: string; actorRole: Role }) {
  const [state, action, pending] = useActionState(updateUser, {});
  const [deleteState, deleteAction, deleting] = useActionState(deleteUser, {});
  const isSelf = account.id === actorId;
  const canManage = actorRole === "ADMIN" || isSelf || !managementRoles.includes(account.role as "ADMIN" | "GESTOR");
  const lockRoleAndStatus = isSelf || (actorRole !== "ADMIN" && managementRoles.includes(account.role as "ADMIN" | "GESTOR"));
  const allowedRoles = rolesFor(actorRole);
  const hasHistory = Object.values(account._count).some((count) => count > 0);
  const historyCount = Object.values(account._count).reduce((sum, count) => sum + count, 0);

  return (
    <li className="rounded-xl border bg-card shadow-xs">
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block truncate font-semibold">{account.name}</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {roleLabels[account.role]} · {account.active ? "Acesso ativo" : "Acesso desativado"}
              {account.sourcePersonId ? " · Vinculado ao novabase" : " · Conta independente"}
            </span>
          </span>
          <span className="text-sm font-medium text-primary group-open:hidden">Editar</span>
          <span className="hidden text-sm font-medium text-primary group-open:inline">Fechar</span>
        </summary>
        <div className="border-t px-4 py-4 sm:px-5">
          {account.sourcePersonId && !account.sourcePersonActive && (
            <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
              A pessoa vinculada está inativa ou indisponível no novabase; o login dela não será aceito até a origem ser reativada.
            </p>
          )}
          {!canManage ? (
            <p className="text-sm text-muted-foreground">Somente um administrador pode alterar este acesso.</p>
          ) : (
            <>
              <form action={action} className="grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="id" value={account.id} />
                <input type="hidden" name="sourcePersonId" value={account.sourcePersonId ?? ""} />
                <label className="grid gap-1.5 text-sm font-medium">
                  Nome completo
                  {account.sourcePersonId ? (
                    <>
                      <Input value={account.name} readOnly aria-readonly="true" />
                      <input type="hidden" name="name" value={account.name} />
                      <span className="text-xs font-normal text-muted-foreground">Este nome vem do cadastro compartilhado do novabase.</span>
                    </>
                  ) : <Input name="name" defaultValue={account.name} autoComplete="name" required minLength={3} maxLength={120} />}
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Perfil
                  <RoleSelect name="role" defaultValue={account.role} allowedRoles={allowedRoles} disabled={lockRoleAndStatus} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  E-mail
                  <Input name="email" type="email" defaultValue={account.email ?? ""} autoComplete="email" maxLength={254} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  WhatsApp
                  <Input name="phone" type="tel" defaultValue={account.phone ?? ""} autoComplete="tel" maxLength={40} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Acesso
                  <select
                    name="active"
                    defaultValue={String(account.active)}
                    disabled={lockRoleAndStatus}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60"
                  >
                    <option value="true">Ativo</option>
                    <option value="false">Desativado</option>
                  </select>
                  {lockRoleAndStatus && <input type="hidden" name="active" value={String(account.active)} />}
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Nova senha
                  <Input name="password" type="password" autoComplete="new-password" minLength={minPasswordLength} maxLength={maxPasswordLength} />
                  <span className="text-xs font-normal text-muted-foreground">Opcional. Deixe em branco para manter a senha atual.</span>
                </label>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar alterações"}</Button>
                  <Feedback state={state} />
                </div>
              </form>
              {!isSelf && !hasHistory && (
                <form
                  action={deleteAction}
                  className="mt-5 border-t pt-4"
                  onSubmit={(event) => {
                    if (!window.confirm("Excluir permanentemente este acesso? Esta ação não pode ser desfeita.")) event.preventDefault();
                  }}
                >
                  <input type="hidden" name="id" value={account.id} />
                  <Button type="submit" variant="destructive" disabled={deleting}>{deleting ? "Excluindo…" : "Excluir acesso"}</Button>
                  <div className="mt-2"><Feedback state={deleteState} /></div>
                </form>
              )}
              {hasHistory && (
                <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
                  Este acesso tem {historyCount} vínculo(s) com imóveis, ordens ou histórico. Para preservar os registros, desative o acesso em vez de excluir a conta.
                </p>
              )}
            </>
          )}
        </div>
      </details>
    </li>
  );
}

export function UserManagement({ accounts, people, actorId, actorRole }: Props) {
  return (
    <>
      <CreateAccount actorRole={actorRole} people={people} />
      <section aria-label="Contas cadastradas">
        <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold">Contas cadastradas</h2>
          <p className="text-sm text-muted-foreground">{accounts.length} {accounts.length === 1 ? "conta" : "contas"}</p>
        </header>
        {accounts.length ? (
          <ul className="space-y-3">
            {accounts.map((account) => <UserCard key={account.id} account={account} actorId={actorId} actorRole={actorRole} />)}
          </ul>
        ) : (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Nenhuma conta cadastrada.</p>
        )}
      </section>
    </>
  );
}
