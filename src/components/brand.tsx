import { Building2 } from "lucide-react";

export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Building2 className="size-5" aria-hidden="true" />
      </span>
      <span className="whitespace-nowrap text-base font-semibold tracking-tight sm:text-lg">Novo Gestor</span>
    </div>
  );
}
