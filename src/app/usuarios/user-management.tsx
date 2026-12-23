"use client";

import { useState } from "react";
import { CheckCircle2, Pencil, Search, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Role } from "@/generated/prisma/enums";
import {
  allowedGrants,
  accountRoles,
  teamRoles,
  roleLabels,
  roles,
} from "@/lib/roles";
import { AccountDialog, type Account, type Panel } from "./account-dialog";

type Props = {
  editSelf?: boolean;
  actorRole: Role;
  accounts: Account[];
  newProvider: boolean;
  group: string;
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

function matches(account: Account, query: string) {
  if (
    !query ||
    normalize(account.name).includes(query) ||
    account.username?.includes(query) ||
    account.email?.toLowerCase().includes(query)
  )
    return true;
  const digits = query.replace(/\D/g, "");
  return Boolean(
    digits && /^[+()\d .-]+$/.test(query) && account.phone?.includes(digits),
  );
}

const selectClass =
  "h-10 min-w-0 rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-ring";

export function UserManagement({
  editSelf,
  actorRole,
  accounts,
  newProvider,
  group,
}: Props) {
  const team = group === "equipe";
  const providersOnly = group === "prestadores";
  const members = accounts.filter((a) =>
    team
      ? accountRoles(a.role, a.roles).some((r) => teamRoles.includes(r))
      : !providersOnly || accountRoles(a.role, a.roles).includes("PRESTADOR"),
  );
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState("");
  const [status, setStatus] = useState("");
  const [notice, setNotice] = useState("");
  const me = editSelf ? accounts.find((a) => a.self) : undefined;
  const [panel, setPanel] = useState<Panel | null>(
    me
      ? { intent: "edit", account: me }
      : newProvider
        ? { intent: "create", role: "PRESTADOR" }
        : null,
  );
  const term = normalize(query);
  const visible = members.filter(
    (account) =>
      (!profile ||
        accountRoles(account.role, account.roles).some((r) => r === profile)) &&
      (!status ||
        (status === "active") === (account.active && !account.blocked)) &&
      matches(account, term),
  );

  function clearFilters() {
    setQuery("");
    setProfile("");
    setStatus("");
  }

  function close(message?: string) {
    if (editSelf)
      window.history.replaceState(null, "", "/pessoas?grupo=equipe");
    if (newProvider)
      window.history.replaceState(null, "", "/pessoas?grupo=prestadores");
    if (message && panel?.intent === "create") clearFilters();
    setNotice(message ?? "");
    setPanel(null);
  }

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">
            {team
              ? "Equipe da imobiliária"
              : providersOnly
                ? "Prestadores"
                : "Todas as contas de acesso"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {team
              ? "Cadastre os funcionários e defina suas funções e dados de acesso no Imogestor."
              : providersOnly
                ? "Prestadores podem entrar com o WhatsApp ou nome de usuário cadastrado."
                : "Contas com login, inclusive acessos desativados."}
          </p>
        </div>
        <Button
          className="h-10"
          onClick={() =>
            setPanel({
              intent: "create",
              role: providersOnly
                ? "PRESTADOR"
                : (allowedGrants(actorRole).find(
                    (value) => value === profile,
                  ) ?? "ATENDENTE"),
            })
          }
        >
          <UserPlus aria-hidden="true" />
          {providersOnly ? "Adicionar prestador" : "Criar acesso"}
        </Button>
      </header>
      {notice && (
        <p
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="size-4" aria-hidden="true" />
          {notice}
        </p>
      )}
      <section
        aria-label="Usuários cadastrados"
        className="overflow-hidden rounded-xl border bg-card shadow-xs"
      >
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="relative col-span-2 sm:col-span-1">
            <Search
              aria-hidden="true"
              className="absolute top-3 left-3 size-4 text-muted-foreground"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 pl-9"
              aria-label="Buscar usuário"
              placeholder="Nome, usuário, e-mail ou telefone"
            />
          </label>
          {!providersOnly && (
            <select
              aria-label="Filtrar por perfil"
              className={selectClass}
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
            >
              <option value="">Todos os perfis</option>
              {(team ? teamRoles : roles).map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Filtrar por acesso"
            className={selectClass}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todos os acessos</option>
            <option value="active">Ativos</option>
            <option value="inactive">Inativos</option>
          </select>
        </div>
        <div className="flex min-h-10 items-center justify-between gap-2 border-y bg-secondary/50 px-4 text-xs font-medium text-muted-foreground">
          <span aria-live="polite">{visible.length} com acesso cadastrado</span>
          {(query || profile || status) && (
            <Button variant="link" size="sm" onClick={clearFilters}>
              Limpar filtros
            </Button>
          )}
        </div>
        <ul className="divide-y">
          {visible.map((account) => {
            const { id, name, role, active, blocked, self, hasHistory } =
              account;
            const enabled = active && !blocked;
            return (
              <li
                key={id}
                className="grid items-center gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1fr)_10rem_10rem_14rem]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary font-semibold text-primary"
                  >
                    {name.slice(0, 1).toLocaleUpperCase("pt-BR")}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold wrap-anywhere">
                      {name}
                      {self && (
                        <span className="ml-2 text-xs text-primary">Você</span>
                      )}
                    </p>
                    <p className="text-xs wrap-anywhere text-muted-foreground">
                      {[account.username, account.email, account.phone]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">
                  {accountRoles(role, account.roles)
                    .map((r) => roleLabels[r])
                    .join(" · ")}
                </p>
                <div>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${enabled ? "bg-emerald-50 text-emerald-800" : "bg-zinc-100 text-zinc-700"}`}
                  >
                    {blocked
                      ? "Inativo na equipe"
                      : active
                        ? "Ativo"
                        : "Desativado"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Editar ${name}`}
                    onClick={() => setPanel({ intent: "edit", account })}
                  >
                    <Pencil aria-hidden="true" />
                    Editar
                  </Button>
                  {!self && actorRole !== "RH" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive hover:text-destructive"
                      title={
                        hasHistory
                          ? "Exclusão indisponível por histórico vinculado"
                          : "Excluir usuário"
                      }
                      aria-label={`Excluir ${name}`}
                      disabled={hasHistory}
                      onClick={() => setPanel({ intent: "delete", account })}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                  {!self &&
                    (actorRole !== "RH" || active) &&
                    (!blocked || active) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`${active ? "Desativar" : "Reativar"} ${name}`}
                        onClick={() =>
                          setPanel({
                            intent: active ? "deactivate" : "activate",
                            account,
                          })
                        }
                      >
                        {active ? "Desativar" : "Reativar"}
                      </Button>
                    )}
                </div>
                {hasHistory && !self && (
                  <p className="text-xs text-muted-foreground sm:col-span-full">
                    O histórico vinculado impede a exclusão.{" "}
                    {active
                      ? "Desative o acesso para bloquear a entrada."
                      : "O histórico foi preservado."}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {!visible.length && (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Nenhum usuário encontrado.
          </p>
        )}
      </section>
      {panel && (
        <AccountDialog actorRole={actorRole} panel={panel} close={close} />
      )}
    </>
  );
}
