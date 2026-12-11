import type { Metadata } from "next";
import { OperationShell } from "@/components/operation-shell";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { getNovabasePeople, listNovabasePeople } from "@/lib/novabase-catalog";
import { managementRoles } from "@/lib/roles";
import { UserManagement } from "./user-management";

export const metadata: Metadata = { title: "Usuários" };

export default async function UsersPage() {
  const actor = await requireUser(managementRoles);
  const db = getDatabase();
  const [accounts, people] = await Promise.all([
    db.user.findMany({
      select: {
        id: true,
        name: true,
        sourcePersonId: true,
        email: true,
        phone: true,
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
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
    }),
    listNovabasePeople(),
  ]);
  const sourceIds = accounts.flatMap(({ sourcePersonId }) => sourcePersonId ? [sourcePersonId] : []);
  const linkedPeople = new Map((await getNovabasePeople(sourceIds)).map((person) => [person.id, person]));
  const linkedIds = new Set(sourceIds);
  const accountRows = accounts.map((account) => ({
    ...account,
    name: account.sourcePersonId ? linkedPeople.get(account.sourcePersonId)?.name ?? "Pessoa indisponível" : account.name,
    sourcePersonActive: account.sourcePersonId ? linkedPeople.get(account.sourcePersonId)?.active ?? false : null,
  }));
  const availablePeople = people
    .filter((person) => person.active && !linkedIds.has(person.id))
    .map(({ id, name, role }) => ({ id, name, role }));

  return (
    <OperationShell user={actor} section="usuarios">
      <header className="mb-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Usuários e acessos</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Gerencie quem pode entrar no Novo Gestor. Vincular uma pessoa usa o cadastro existente do novabase sem alterar os dados compartilhados.
        </p>
      </header>
      <UserManagement accounts={accountRows} people={availablePeople} actorId={actor.id} actorRole={actor.role} />
    </OperationShell>
  );
}
