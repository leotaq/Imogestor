"use client";

import { useActionState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { restoreTicket } from "./actions";

export function RestoreButton({ id, version, protocol }: { id: string; version: string; protocol: string }) {
  const [state, action, pending] = useActionState(restoreTicket, {});
  return <form action={action} className="grid gap-2 sm:max-w-56">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="version" value={version} />
    <Button type="submit" disabled={pending} aria-label={"Restaurar " + protocol}>
      <RotateCcw />{pending ? "Restaurando…" : "Restaurar"}
    </Button>
    {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
  </form>;
}
