import { inspectionStatuses } from "@/lib/inspections";
type Status = keyof typeof inspectionStatuses;
const colors: Record<Status,string> = {
  SOLICITADA: "bg-yellow-100 text-yellow-900",
  AGENDADA: "bg-blue-100 text-blue-900",
  REAGENDAR: "bg-orange-100 text-orange-900",
  REALIZADA: "bg-green-100 text-green-900",
  FINALIZADA: "bg-emerald-800 text-white",
  CANCELADA: "bg-red-100 text-red-900",
};
export function Badge({status}:{status:Status}) {
  return <span className={`inline-flex max-w-full items-center leading-4 gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${colors[status]}`}>
    <span aria-hidden>{status==="FINALIZADA"?"✓":"●"}</span>{inspectionStatuses[status]}
  </span>;
}
