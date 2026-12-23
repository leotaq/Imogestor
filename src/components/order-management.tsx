"use client";

import { PropertyCode } from "@/components/property-code";
import { propertyCodeLabel } from "@/lib/property-code";
import { useState, useTransition } from "react";
import { Dialog } from "radix-ui";
import { Pencil, Trash2 } from "lucide-react";
import { findProperties, manageOrder } from "@/app/ordens/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ContactSearch } from "@/components/contact-search";
import { categories, requesterTypes, urgencies } from "@/lib/tickets";

type Order = {
  internal?:boolean; id: string; version: string; protocol: string; description: string;
  category: keyof typeof categories; urgency: keyof typeof urgencies;
  property: string; name: string; phone: string; kind: keyof typeof requesterTypes | null;
};
const field = "grid min-w-0 gap-1.5 text-sm font-medium";
const control = "min-w-0 rounded-md border bg-card p-2 text-sm font-normal";

function EditFields({ order }: { order: Order }) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<{ id: string; code: string; address: string }[]>([]);
  const [searching, search] = useTransition();
  const [message, setMessage] = useState("");
  const [replace, setReplace] = useState(false);
  const [person, setPerson] = useState({ name: order.name, phone: order.phone, kind: order.kind ?? "INQUILINO" });
  return <>
    <div className="grid grid-cols-2 gap-3">
      <label className={field}>Categoria<select className={control} name="category" defaultValue={order.category}>
        {Object.entries(categories).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select></label>
      <label className={field}>Urgência<select className={control} name="urgency" defaultValue={order.urgency}>
        {Object.entries(urgencies).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select></label>
    </div>
    <p className="text-xs text-muted-foreground">Mudar a urgência recalcula o prazo a partir da abertura.</p>
    <label className={field}>Descrição<textarea name="description" className={control} rows={5} minLength={15} maxLength={4000} required defaultValue={order.description} /></label>
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Trocar imóvel · <PropertyCode code={order.property}/></summary>
      <div className="my-3 flex gap-2">
        <Input type="search" aria-label="Buscar imóvel" placeholder="COD ou endereço" maxLength={120}
          value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} />
        <Button type="button" variant="outline" disabled={searching} onClick={() => search(async () => {
          try {
            const result = await findProperties(query);
            setOptions(result.rows);
            setMessage(!result.rows.length ? "Nenhum imóvel encontrado." : result.more ? "Refine a busca para ver outros imóveis." : "");
          } catch { setMessage("Não foi possível buscar os imóveis."); }
        })}>{searching ? "Buscando…" : "Buscar"}</Button>
      </div>
      {message && <p role="status">{message}</p>}
      {options.length > 0 && <select aria-label="Novo imóvel" className={control + " w-full"} name="propertyId" defaultValue="">
        <option value="">Manter imóvel atual</option>
        {options.map(p => <option key={p.id} value={p.id}>{propertyCodeLabel(p.code)} · {p.address}</option>)}
      </select>}
    </details>
    {!order.internal && <label className="flex gap-2 text-sm font-medium"><input type="checkbox" name="replaceContact" checked={replace} onChange={e => setReplace(e.target.checked)} />
      Alterar contato {order.name && "· " + order.name}
    </label>}
    {replace && <div className="grid gap-3 rounded-lg border p-3">
      <ContactSearch select={({ name, kind, phone }) => setPerson({ name, kind, phone })} />
      <label className={field}>Vínculo<select className={control} name="kind" value={person.kind} onChange={e => setPerson({ ...person, kind: e.target.value as typeof person.kind })}>
        {Object.entries(requesterTypes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select></label>
      <label className={field}>Nome completo<Input name="name" required minLength={3} maxLength={120} value={person.name} onChange={e => setPerson({ ...person, name: e.target.value })} /></label>
      <label className={field}>WhatsApp com DDD<Input name="phone" type="tel" required maxLength={40} value={person.phone} onChange={e => setPerson({ ...person, phone: e.target.value })} /></label>
      <p className="text-xs text-muted-foreground">Um novo contato será salvo em Pessoas se ainda não existir. As outras ordens permanecem iguais.</p>
    </div>}
  </>;
}

export function OrderManagement({ order, canDelete }: { order: Order; canDelete: boolean }) {
  const [intent, setIntent] = useState<"edit" | "delete" | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const deleting = intent === "delete";
  function open(mode: typeof intent) {
    setError("");
    setNotice("");
    setIntent(mode);
  }
  return <>
    <Button variant="outline" onClick={() => open("edit")}><Pencil />Editar ordem</Button>
    {canDelete && <Button variant="outline" className="text-destructive" onClick={() => open("delete")}><Trash2 />Excluir ordem</Button>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <Dialog.Root open={!!intent} onOpenChange={value => { if (!value && !pending) open(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[92dvh] w-[min(34rem,calc(100%-2rem))] -translate-1/2 overflow-y-auto rounded-xl bg-card p-5 shadow-xl">
          <Dialog.Title className="text-lg font-semibold">{deleting ? "Excluir" : "Editar"} {order.protocol}{deleting && "?"}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">{deleting
            ? "A ordem irá para a lixeira e sairá do painel e do financeiro. Um administrador poderá restaurá-la com os anexos. O link de aprovação será invalidado."
            : "A edição mantém o status, os orçamentos e os pagamentos registrados."}</Dialog.Description>
          <form className="mt-4 grid gap-4" onSubmit={event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            setError("");
            start(async () => {
              const result = await manageOrder({}, data);
              if (result.error) setError(result.error);
              if (result.success) { open(null); setNotice(result.success); }
            });
          }}>
            <input type="hidden" name="intent" value={intent ?? ""} />
            <input type="hidden" name="id" value={order.id} />
            <input type="hidden" name="version" value={order.version} />
            {!deleting && <EditFields order={order} />}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={pending} onClick={() => open(null)}>Cancelar</Button>
              <Button type="submit" disabled={pending} variant={deleting ? "destructive" : "default"}>{pending ? "Aguarde…" : deleting ? "Confirmar exclusão" : "Salvar alterações"}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}
