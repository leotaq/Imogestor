import { useState, useTransition, type FormEvent } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { minPasswordLength, maxPasswordLength } from "@/lib/credentials";
import {
  accountRoles,
  roleDescriptions,
  roleLabels,
  allowedGrants,
} from "@/lib/roles";
import { manageUser } from "./actions";

export type Account = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  role: Role;
  roles: Role[];
  active: boolean;
  linked: boolean;
  blocked: boolean;
  self: boolean;
  hasHistory: boolean;
  version: number;
};

export type Panel =
  | { intent: "create"; role: Role }
  | { intent: "edit" | "delete" | "activate" | "deactivate"; account: Account };

const labels = {
  create: ["Adicionar usuário", "Criar usuário"],
  edit: ["Editar usuário", "Salvar alterações"],
  delete: ["Excluir usuário?", "Excluir usuário"],
  deactivate: ["Desativar acesso?", "Desativar acesso"],
  activate: ["Reativar acesso?", "Reativar acesso"],
};
const field = "grid min-w-0 gap-1.5 text-sm font-medium";
const select =
  "h-9 min-w-0 rounded-md border border-input bg-card px-2 text-sm shadow-xs focus-visible:outline-ring";

function AccountFields({
  account,
  initialRole,
  actorRole,
}: {
  actorRole: Role;
  account?: Account;
  initialRole: Role;
}) {
  const roles = allowedGrants(actorRole, account?.self);
  const fixed = account?.self && actorRole !== "ADMIN";
  const [role, setRole] = useState(initialRole);
  const [selected, setSelected] = useState<Role[]>(
    account ? accountRoles(account.role, account.roles) : [initialRole],
  );
  const provider = selected.includes("PRESTADOR");
  const legacyEmail = provider && Boolean(account?.email);
  return (
    <div className="grid gap-4">
      <label className={field}>
        Perfil
        {account?.self ? (
          <>
            <Input readOnly value={roleLabels[role]} />
            <input type="hidden" name="role" value={role} />
          </>
        ) : (
          <select
            name="role"
            className={select}
            value={role}
            onChange={(event) => {
              const next = event.target.value as Role;
              setRole(next);
              setSelected((current) =>
                next === "RH"
                  ? ["RH"]
                  : accountRoles(
                      next,
                      current.filter((r) => r !== "RH"),
                    ),
              );
            }}
          >
            {roles.map((value) => (
              <option key={value} value={value}>
                {roleLabels[value]}
              </option>
            ))}
          </select>
        )}
        <span className="text-xs font-normal text-muted-foreground">
          {roleDescriptions[role]}
        </span>
      </label>
      <fieldset className="grid gap-2 rounded-lg border p-3">
        <legend className="px-1 text-sm font-semibold">Cargos da conta</legend>
        {role === "RH" && (
          <p className="text-sm text-muted-foreground">
            O perfil RH usa uma conta exclusiva para manter o bloqueio
            financeiro.
          </p>
        )}
        {account?.self && actorRole === "ADMIN" && (
          <p className="rounded-lg bg-secondary p-3 text-sm text-primary">
            Seu acesso de administrador do sistema é permanente. Marque os
            cargos adicionais e use Trocar função para atuar com cada perfil.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          O perfil acima é a função inicial. Marque também os outros cargos
          necessários.
        </p>
        {roles.map((value) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="roles"
              value={value}
              checked={selected.includes(value)}
              disabled={
                fixed ||
                value === role ||
                value === "ADMIN" ||
                (role !== "ADMIN" && (role === "RH" || value === "RH"))
              }
              onChange={(event) =>
                setSelected((current) =>
                  event.target.checked
                    ? accountRoles(role, [...current, value])
                    : current.filter((item) => item !== value),
                )
              }
            />
            {((fixed && selected.includes(value)) ||
              value === role ||
              (value === "ADMIN" && selected.includes(value))) && (
              <input type="hidden" name="roles" value={value} />
            )}
            {roleLabels[value]}
          </label>
        ))}
      </fieldset>
      <label className={field}>
        Nome completo
        <Input
          name="name"
          defaultValue={account?.name}
          required
          minLength={3}
          maxLength={120}
        />
      </label>
      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-1 text-sm font-semibold">Acesso ao painel</legend>
        <p className="text-xs text-muted-foreground">
          {provider
            ? "O WhatsApp é obrigatório para os convites. Você também pode definir um nome de usuário."
            : "Preencha pelo menos um dos campos abaixo. Qualquer um deles pode ser usado para entrar com a senha."}
        </p>
        <label className={field}>
          Nome de usuário
          <Input
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={account?.username ?? ""}
            placeholder="Ex. ana.silva"
            minLength={3}
            maxLength={40}
          />
          <span className="text-xs font-normal text-muted-foreground">
            Comece com uma letra. Use de 3 a 40 caracteres entre letras sem
            acento, números, ponto, hífen e sublinhado.
          </span>
        </label>
        {(!provider || legacyEmail) && (
          <label className={field}>
            {legacyEmail
              ? "E-mail de acesso anterior (opcional)"
              : "E-mail (opcional)"}
            <Input
              type="email"
              name="email"
              autoComplete="off"
              defaultValue={account?.email ?? ""}
              maxLength={254}
            />
          </label>
        )}
        <label className={field}>
          {provider ? "WhatsApp de acesso" : "Telefone com DDD (opcional)"}
          <Input
            name="phone"
            type="tel"
            autoComplete="off"
            defaultValue={account?.phone ?? ""}
            maxLength={40}
            required={provider}
            placeholder="(51) 99999-9999"
          />
          {provider && account && account.role !== "PRESTADOR" && (
            <span className="text-xs font-normal text-muted-foreground">
              O WhatsApp é necessário para os convites de cotação.
            </span>
          )}
        </label>
      </fieldset>
      {actorRole === "RH" ? (
        <p className="text-sm text-muted-foreground">
          A administração ou gerência define a senha e ativa os novos acessos.
        </p>
      ) : (
        <label className={field}>
          {account ? "Nova senha (opcional)" : "Senha inicial"}
          <Input
            type="password"
            name="password"
            autoComplete="new-password"
            required={!account}
            minLength={minPasswordLength}
            maxLength={maxPasswordLength}
          />
          <span className="text-xs font-normal text-muted-foreground">
            {account && "Deixe em branco para manter a senha. "}Use de{" "}
            {minPasswordLength} a {maxPasswordLength} caracteres.
          </span>
        </label>
      )}
      {account?.self && (
        <p className="text-sm text-muted-foreground">
          Se você mudar seus dados de acesso ou senha, entre novamente com os
          novos dados.
        </p>
      )}
    </div>
  );
}

export function AccountDialog({
  panel,
  close,
  actorRole,
}: {
  actorRole: Role;
  panel: Panel;
  close: (message?: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const { intent } = panel;
  const account = panel.intent === "create" ? undefined : panel.account;
  const [title, submitLabel] = labels[intent];
  const description = {
    create: "Defina o perfil e os dados que a pessoa vai usar para entrar.",
    edit: "Atualize os dados de acesso de " + account?.name + ".",
    delete:
      "O acesso de " +
      account?.name +
      " será excluído permanentemente. Essa ação não pode ser desfeita.",
    deactivate:
      account?.name +
      " perderá o acesso ao sistema. O histórico será preservado e você poderá reativar a conta.",
    activate:
      account?.name + " poderá entrar novamente com a senha cadastrada.",
  }[intent];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await manageUser(data);
        if (result.error) setError(result.error);
        else close(result.success);
      } catch {
        setError(
          "Não foi possível confirmar a mudança. Atualize a página e confira a conta.",
        );
      }
    });
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[92dvh] w-[min(30rem,calc(100%-2rem))] -translate-1/2 overflow-y-auto rounded-xl bg-card p-5 shadow-xl sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-xl font-semibold tracking-tight">
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button
                aria-label="Fechar"
                size="icon-sm"
                variant="ghost"
                disabled={pending}
              >
                <X />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-2 text-sm wrap-anywhere text-muted-foreground">
            {description}
          </Dialog.Description>
          <form onSubmit={submit} className="mt-5 space-y-5">
            <input type="hidden" name="intent" value={intent} />
            {account && (
              <>
                <input type="hidden" name="id" value={account.id} />
                <input type="hidden" name="version" value={account.version} />
              </>
            )}
            {(intent === "edit" || intent === "create") && (
              <AccountFields
                actorRole={actorRole}
                account={account}
                initialRole={
                  panel.intent === "create" ? panel.role : panel.account.role
                }
              />
            )}
            {intent === "delete" && account?.linked && (
              <p className="text-sm">
                O cadastro na equipe da imobiliária será mantido.
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-md bg-red-50 p-3 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <Dialog.Close asChild>
                <Button type="button" variant="outline" disabled={pending}>
                  Cancelar
                </Button>
              </Dialog.Close>
              <Button
                type="submit"
                variant={
                  intent === "delete" || intent === "deactivate"
                    ? "destructive"
                    : "default"
                }
                disabled={pending}
              >
                {pending ? "Salvando…" : submitLabel}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
