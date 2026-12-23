import { z } from "zod";
import { OperationShell } from "@/components/operation-shell";
import { Nav } from "@/components/contracts/common";
import { NewContract } from "@/components/contracts/new";
import { requireUser } from "@/lib/access";
import { documentReviewRoles } from "@/lib/roles";
import { inspectionPeople } from "@/lib/inspection-queries";
import { getNovabaseProperties } from "@/lib/novabase-catalog";
import { saoPauloDateInput } from "@/lib/tickets";

export default async function NewContractPage({
  searchParams,
}: {
  searchParams: Promise<{ imovel?: string }>;
}) {
  const user = await requireUser(documentReviewRoles);
  const id = z.uuid().safeParse((await searchParams).imovel);
  const [inspectors, properties] = await Promise.all([
    inspectionPeople(),
    id.success ? getNovabaseProperties([id.data]) : Promise.resolve([]),
  ]);
  const p = properties[0];
  return (
    <OperationShell user={user} section="contratos">
      <h1 className="mb-5 text-2xl font-semibold tracking-tight sm:text-3xl">
        Nova solicitação de contrato
      </h1>
      <Nav role={user.role} active="nova" />
      <NewContract
        inspectors={inspectors}
        today={saoPauloDateInput(new Date())}
        cfg={configOf(
          (
            await getDatabase().contractSettings.findUnique({
              where: { id: 1 },
            })
          )?.config,
        )}
        initial={p ? { id: p.id, code: p.code, address: p.address } : undefined}
      />
    </OperationShell>
  );
}
import { configOf } from "@/lib/contracts";
import { getDatabase } from "@/lib/db";
