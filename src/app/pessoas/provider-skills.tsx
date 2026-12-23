"use client";

import { useActionState } from "react";
import type { TicketCategory } from "@/generated/prisma/enums";
import { categories } from "@/lib/tickets";
import { Button } from "@/components/ui/button";
import { updateSpecialties } from "./actions";

export function ProviderSkills({ id, name, specialties }: {
  id: string; name: string; specialties: TicketCategory[];
}) {
  const [state, action, pending] = useActionState(updateSpecialties, {});
  return <form action={action} className="rounded-xl border bg-card p-4 text-sm">
    <input type="hidden" name="id" value={id} />
    <fieldset className="grid grid-cols-2 gap-2" disabled={pending}>
      <legend className="mb-3 font-semibold">{name}</legend>
      {(Object.keys(categories) as TicketCategory[]).map(key =>
        <label key={key} className="flex items-center gap-2">
          <input type="checkbox" name="specialties" value={key} defaultChecked={specialties.includes(key)} />
          {categories[key]}
        </label>)}
    </fieldset>
    <Button className="mt-4" variant="outline" disabled={pending}>{pending ? "Salvando…" : "Salvar especialidades"}</Button>
    <p role="status" className="mt-1">{state.error ?? state.success}</p>
  </form>;
}
