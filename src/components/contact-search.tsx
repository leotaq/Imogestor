"use client";

import { useEffect, useState } from "react";
import { findContacts } from "@/app/pessoas/actions";
import type { ContactRow } from "@/lib/contacts";
import { requesterTypes } from "@/lib/tickets";
import { Input } from "@/components/ui/input";

export function ContactSearch({ property, select }: { property?: string; select: (row: ContactRow) => void }) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<ContactRow[]>([]);
  const [message, setMessage] = useState("");
  const term = query.trim();
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      if (term.length < 2 && (!property || term)) return;
      try {
        const result = await findContacts(term, property);
        if (current) {
          setRows(result);
          setMessage(result.length ? "" : term ? "Nenhum resultado. Preencha os dados abaixo." : "Nenhum contato anterior neste imóvel.");
        }
      } catch { if (current) setMessage("Busca indisponível. Você pode preencher o contato abaixo."); }
    }, 250);
    return () => { current = false; clearTimeout(timer); };
  }, [term, property]);

  return <div className="grid gap-2">
    <label className="grid gap-1.5 text-sm font-medium">Buscar contato salvo
      <Input type="search" maxLength={120} value={query} placeholder="Nome ou WhatsApp"
        onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
        onChange={e => { setQuery(e.target.value); setRows([]); setMessage(""); }} />
    </label>
    <p role="status" className="text-xs text-muted-foreground">{message || (term ? "Digite pelo menos dois caracteres para buscar em todos os contatos." : property ? "Solicitantes anteriores deste imóvel" : "Busque em toda a imobiliária ou preencha um novo contato abaixo.")}</p>
    {rows.length > 0 && <ul className="max-h-56 divide-y overflow-auto rounded-lg border">
      {rows.map(row => <li key={row.id}><button type="button" onClick={() => select(row)}
        className="flex w-full flex-wrap justify-between gap-1 px-3 py-2 text-left text-sm hover:bg-secondary">
        <strong className="wrap-anywhere">{row.name}</strong><span>{requesterTypes[row.kind]} · {row.phone}</span>
      </button></li>)}
    </ul>}
  </div>;
}
