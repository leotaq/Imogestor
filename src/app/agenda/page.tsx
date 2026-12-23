import { OperationShell } from "@/components/operation-shell";
import { requireUser } from "@/lib/access";
import { teamRoles } from "@/lib/roles";
import { calendarRange } from "@/lib/agenda";
import { agendaEntries } from "@/lib/agenda-query";
import { saoPauloDateInput } from "@/lib/tickets";
import { Calendar } from "./calendar";
export const metadata = { title: "Agenda Geral" };
export default async function Agenda({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; modo?: string }>;
}) {
  const user = await requireUser(teamRoles);
  const params = await searchParams,
    now = new Date(),
    today = saoPauloDateInput(now);
  const range = calendarRange(
    params.modo || "semana",
    params.data || today,
    today,
  );
  const entries = await agendaEntries(user, range, now);
  return (
    <OperationShell user={user} section="agenda">
      <Calendar
        key={user.id + user.role}
        range={range}
        entries={entries}
        today={today}
      />
    </OperationShell>
  );
}
