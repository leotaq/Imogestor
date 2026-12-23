import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { hasHistory, userLinks } from "@/lib/user-management";
import { UserManagement } from "./user-management";

export async function Accounts({ group, create }: { group: string; create: boolean }) {
  const actor = await requireUser(["ADMIN"]);
  const accounts = await getDatabase().user.findMany({
      select: {
        id: true, name: true, sourcePersonId: true, username: true, email: true, phone: true,
        role: true, roles: true, active: true, sessionVersion: true, _count: { select: userLinks },
      },
    });
  const rows = accounts.map(({ sourcePersonId, _count, id, name, role, roles, active, username, email, phone, sessionVersion }) => {
    const self = id === actor.id;
    return {
      id, role, roles, active, self, version: sessionVersion, hasHistory: hasHistory(_count),
      name,
      linked: Boolean(sourcePersonId), blocked: Boolean(sourcePersonId),
      username, email, phone,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return <UserManagement key={group} accounts={rows}
    group={group} newProvider={create && group === "prestadores"} />;
}
