import { propertyCodeLabel } from "@/lib/property-code";

export function PropertyCode({ code }: { code?: string | null }) {
  const label = propertyCodeLabel(code);
  const color = label === "Sem COD"
    ? "bg-muted text-muted-foreground ring-border"
    : "bg-emerald-100 text-emerald-950 ring-emerald-700/20";
  return (
    <span className={`inline-block max-w-full rounded-md px-2 py-1 align-middle text-xs leading-4 font-bold tracking-wide tabular-nums ring-1 ring-inset [overflow-wrap:anywhere] ${color}`}>
      {label}
    </span>
  );
}
