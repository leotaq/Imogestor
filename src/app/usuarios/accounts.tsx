import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { listNovabasePeople } from "@/lib/novabase-catalog";
import { hasHistory, userLinks } from "@/lib/user-management";
import { UserManagement } from "./user-management";

export async function Accounts({ group, create }: { group: string; create: boolean }) {
  const actor = await requireUser(["ADMIN"]);
  const [accounts, people] = await Promise.all([
    getDatabase().user.findMany({
      select: {
        id: true, name: true, sourcePersonId: true, username: true, email: true, phone: true,
        role: true, active: true, sessionVersion: true, _count: { select: userLinks },
      },
    }),
    listNovabasePeople(),
  ]);
  const byId = new Map(people.map((person) => [person.id, person]));
  const linkedIds = new Set(accounts.map((account) => account.sourcePersonId));
  const rows = accounts.map(({ sourcePersonId, _count, id, name, role, active, username, email, phone, sessionVersion }) => {
    const person = sourcePersonId ? byId.get(sourcePersonId) : undefined;
    const self = id === actor.id;
    return {
      id, role, active, self, version: sessionVersion, hasHistory: hasHistory(_count),
      name: sourcePersonId ? person?.name ?? "Pessoa indisponível" : name,
      linked: Boolean(sourcePersonId), blocked: Boolean(sourcePersonId && !person?.active),
      username, email, phone,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const available = people.filter(person => !linkedIds.has(person.id));
  return <UserManagement key={group} accounts={rows} people={available}
    group={group} newProvider={create && group === "prestadores"} />;
}
