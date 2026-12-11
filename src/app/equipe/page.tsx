import type { Metadata } from "next";
import { OperationShell } from "@/components/operation-shell";
import { requireUser } from "@/lib/access";
import { managementRoles } from "@/lib/roles";
import { listNovabasePeople } from "@/lib/novabase-catalog";
import { getDatabase } from "@/lib/db";
import { ProviderForm } from "./provider-form";

export const metadata: Metadata = { title: "Equipe" };

const sourceRoles: Record<string, string> = {
  assistant: "Assistente",
  attendant: "Atendimento",
  inspector: "Vistoria",
  manager: "Gestão",
  marketing: "Marketing",
};

export default async function TeamPage() {
  const user = await requireUser(managementRoles);
  const [people, accounts] = await Promise.all([
    listNovabasePeople(),
    getDatabase().user.findMany({
      where: { sourcePersonId: { not: null } },
      select: { sourcePersonId: true, active: true },
    }),
  ]);
  const enabled = new Set(accounts.filter((account) => account.active).map((account) => account.sourcePersonId));

  return (
    <OperationShell user={user} section="equipe">
      <header className="mb-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Equipe</h1>
        <p className="mt-2 text-sm text-muted-foreground">Cadastro atual da equipe no novabase.</p>
      </header>
      <ProviderForm />
      <ul aria-label="Equipe da imobiliária" className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
        {people.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <div>
              <p className="text-sm font-semibold">{person.name}</p>
              <p className="text-xs text-muted-foreground">{sourceRoles[person.role] ?? "Cargo não mapeado"} · {person.active ? "Cadastro ativo" : "Cadastro inativo"}</p>
            </div>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {person.active && enabled.has(person.id) ? "Acesso habilitado" : "Sem acesso ao Novo Gestor"}
            </span>
          </li>
        ))}
      </ul>
    </OperationShell>
  );
}
