"use client";
import { useActionState, startTransition } from "react";
import { save } from "@/app/contratos/actions";
import { Button } from "@/components/ui/button";
export function Form({
  children,
  intent,
  label,
  row,
  disabled,
}: {
  children?: React.ReactNode;
  intent: string;
  label: string;
  row?: { id: string; revision: number };
  disabled?: boolean;
}) {
  const [state, submit, pending] = useActionState(save, {});
  return (
    <form
      className="grid min-w-0 gap-3 text-sm [&_label]:grid [&_label]:gap-1.5 [&_label]:font-medium [&_input:not([type=checkbox])]:w-full [&_input:not([type=checkbox])]:rounded-md [&_input:not([type=checkbox])]:border [&_input:not([type=checkbox])]:p-2 [&_select]:rounded-md [&_select]:border [&_select]:p-2 [&_textarea]:rounded-md [&_textarea]:border [&_textarea]:p-2"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => submit(data));
      }}
    >
      <input type="hidden" name="intent" value={intent} />
      {row && (
        <>
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="revision" value={row.revision} />
        </>
      )}
      {children}
      {state.error && (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      )}
      {state.success && <p role="status">{state.success}</p>}
      <Button
        disabled={pending || disabled}
        variant={intent === "cancel" ? "destructive" : "default"}
      >
        {pending ? "Salvando…" : label}
      </Button>
    </form>
  );
}
