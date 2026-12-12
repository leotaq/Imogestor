import type { Metadata } from "next";
import { OperationShell } from "@/components/operation-shell";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { listNovabasePeople } from "@/lib/novabase-catalog";
import { hasHistory, userLinks } from "@/lib/user-management";
import { UserManagement } from "./user-management";

export const metadata: Metadata = { title: "Usuários" };

export default async function UsersPage({ searchParams }: {
  searchParams: Promise<{ novo?: string; perfil?: string }>;
}) {
  const actor = await requireUser(["ADMIN"]);
  const [accounts, people, params] = await Promise.all([
    getDatabase().user.findMany({
      select: {
        id: true, name: true, sourcePersonId: true, email: true, phone: true,
        role: true, active: true, sessionVersion: true, _count: { select: userLinks },
      },
    }),
    listNovabasePeople(),
    searchParams,
  ]);
  const byId = new Map(people.map((person) => [person.id, person]));
  const linkedIds = new Set(accounts.map((account) => account.sourcePersonId));
  const rows = accounts.map(({ sourcePersonId, _count, id, name, role, active, email, phone, sessionVersion }) => {
    const person = sourcePersonId ? byId.get(sourcePersonId) : undefined;
    const self = id === actor.id;
    return {
      id, role, active, self, version: sessionVersion, hasHistory: hasHistory(_count),
      name: sourcePersonId ? person?.name ?? "Pessoa indisponível" : name,
      linked: Boolean(sourcePersonId), blocked: Boolean(sourcePersonId && !person?.active),
      email, phone,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const available = people.filter((person) => person.active && !linkedIds.has(person.id))
    .map(({ id, name }) => ({ id, name }));

  return (
    <OperationShell user={actor} section="usuarios">
      <UserManagement accounts={rows} people={available}
        newProvider={params.novo === "prestador"} providersOnly={params.perfil === "PRESTADOR"} />
    </OperationShell>
  );
}
