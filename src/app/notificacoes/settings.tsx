"use client";

import { useActionState, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { channels, kinds, type Kind, type defaultPersonal, type defaultOffice } from "@/lib/notice-rules";
import { saveSettings } from "./actions";

export function SyncBell({ version }: { version: number }) {
  useEffect(() => { window.dispatchEvent(new Event("notices-changed")); }, [version]);
  return null;
}

export function Settings({ config, people = [] }: {
  config: typeof defaultPersonal | typeof defaultOffice;
  people?: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(saveSettings, {});
  const [message, setMessage] = useState("");
  const team = "duty" in config;
  async function enable() {
    try {
      const permission = await Notification.requestPermission();
      setMessage(permission === "granted" ? "Avisos permitidos neste navegador." : "Permita notificações nas configurações do navegador.");
    } catch { setMessage("Notificações indisponíveis neste navegador."); }
  }
  return <details className="rounded-xl border bg-card p-4 text-sm">
    <summary className="cursor-pointer font-semibold text-primary">{team ? "Expediente e plantão" : "Minhas preferências"}</summary>
    <form action={action} className="mt-4 grid gap-4">
      <input name="scope" type="hidden" value={team ? "office" : "personal"} />
      {!team && <label><input type="checkbox" name="custom" defaultChecked={config.custom} /> Restringir meus avisos dentro do expediente</label>}
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">Início<input className="rounded border p-2" type="time" required name="start" defaultValue={config.start} /></label>
        <label className="grid gap-1">Fim<input className="rounded border p-2" type="time" required name="end" defaultValue={config.end} /></label>
        <span className="text-xs text-muted-foreground">Horário de Brasília</span>
      </div>
      {team ? <>
        <fieldset className="flex flex-wrap gap-3"><legend className="mb-2 font-medium">Dias de expediente</legend>
          {["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map((day,i) => <label key={day}>
            <input type="checkbox" name="days" value={i} defaultChecked={config.days.includes(i)} /> {day}
          </label>)}
        </fieldset>
        <fieldset className="flex flex-wrap gap-3"><legend className="mb-2 font-medium">Plantonistas para emergências fora do expediente</legend>
          {people.map(p => <label key={p.id}><input type="checkbox" name="duty" value={p.id} defaultChecked={config.duty.includes(p.id)} /> {p.name}</label>)}
        </fieldset>
      </> : <>
        <p className="text-muted-foreground">O sino mantém as pendências a qualquer hora. Para receber avisos, mantenha o sistema aberto. Fora do expediente, só o plantão recebe emergências.</p>
        <table className="w-full text-center text-xs sm:text-sm"><thead><tr><th className="text-left">Evento</th><th>Visual</th><th>Som</th><th>Desktop</th></tr></thead>
          <tbody>{(Object.keys(kinds) as Kind[]).map(k => <tr key={k} className="border-t">
            <td className="py-2 text-left">{kinds[k]}</td>
            {channels.map((ch,i) => <td key={ch}><input className="size-4 accent-primary" type="checkbox" name={k} value={ch}
              aria-label={kinds[k] + " · " + ["Visual","Som","Desktop"][i]} defaultChecked={config.events[k].includes(ch)} /></td>)}
          </tr>)}</tbody>
        </table>
        <div><Button type="button" variant="outline" onClick={enable}>Permitir avisos no computador</Button>
          <p role="status">{message}</p></div>
      </>}
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={pending}>{pending ? "Salvando…" : "Salvar preferências"}</Button>
        <span role="status">{state.error || state.success}</span>
      </div>
    </form>
  </details>;
}
