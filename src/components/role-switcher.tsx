import { switchRole } from "@/app/cargo/actions";
import { accountRoles, roleLabels } from "@/lib/roles";
import type { Actor } from "@/lib/ticket-policy";

export function RoleSwitcher({user}: {user: Actor}) {
  const available = accountRoles(user.role, user.roles);
  if (available.length < 2) return null;
  return <form action={switchRole} className="grid gap-2">
    <label className="grid gap-1 text-xs font-medium text-muted-foreground">
      Função em uso
      <select name="role" defaultValue={user.role} className="h-9 min-w-0 rounded-md border bg-card px-2 text-sm text-foreground">
        {available.map(role => <option key={role} value={role}>{roleLabels[role]}</option>)}
      </select>
    </label>
    <button className="h-9 rounded-md border px-2 text-xs font-semibold text-primary hover:bg-secondary" >Trocar função</button>
  </form>;
}
