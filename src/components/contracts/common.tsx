import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
export const card =
  "grid min-w-0 content-start gap-4 rounded-xl border bg-card p-5 shadow-sm text-sm [overflow-wrap:anywhere]";
export const fields = {
  owner: "Proprietário",
  tenant: "Inquilino",
  guarantee: "Garantia",
  rent: "Valor do aluguel (R$)",
  start: "Início previsto",
  term: "Prazo do contrato",
  conditions: "Condições e observações",
};
export function Files() {
  return (
    <label>
      Anexos · PDF ou imagens até 4 MB cada, 8 MB no total
      <input
        type="file"
        multiple
        name="files"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
      />
    </label>
  );
}
export function Nav({
  role,
  active,
  count,
}: {
  role: string;
  active?: string;
  count?: number;
}) {
  return (
    <nav className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-2">
      {Object.entries({
        lista: "Solicitações",
        agenda: "Agenda",
        quadro: "Quadro",
        historico: "Histórico",
        avisos: "Avisos" + (count ? " (" + count + ")" : ""),
        ...(role === "ADMIN" ? { config: "Configurações" } : {}),
      }).map(([k, v]) => (
        <Link
          key={k}
          className={
            "py-2 text-sm " +
            (active === k
              ? "font-semibold text-primary underline decoration-2 underline-offset-8"
              : "text-muted-foreground hover:text-primary")
          }
          href={"/contratos?view=" + k}
        >
          {v}
        </Link>
      ))}
      {role !== "GESTOR_CONTRATOS" && (
        <Link
          className={buttonVariants({ size: "sm", className: "sm:ml-auto" })}
          href="/contratos/nova"
        >
          <Plus />
          Nova solicitação
        </Link>
      )}
    </nav>
  );
}
