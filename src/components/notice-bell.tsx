"use client";

import { Bell, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { defaultPersonal } from "@/lib/notice-rules";
import { reminders,type Preview } from "@/lib/daily-reminders";

type Feed = { notices: Preview[]; allowed: { normal: boolean; emergency: boolean }; events: typeof defaultPersonal.events; today: string };

type InspectionPreview={id:string;inspectionId:string;protocol:string;title:string};
export function NoticeBell({ userId, maintenance=true, inspections=false }: { userId: string; maintenance?:boolean; inspections?:boolean }) {
  const [inspectionItems,setInspectionItems]=useState<InspectionPreview[]>([]);
  const [items,setItems] = useState<Preview[] | null>(null);
  const [message,setMessage] = useState("");
  const [open,setOpen] = useState(false);
  const refreshFeed = useRef<() => void>(() => {});
  const area = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!area.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) { if (event.key === "Escape") setOpen(false); }
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return () => {
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("keydown",escape);
    };
  },[]);
  useEffect(()=>{
    if(!inspections) return;
    const abort=new AbortController();
    async function refreshInspections() {
      try {
        const response=await fetch("/api/vistorias/avisos",{cache:"no-store",signal:abort.signal});
        if(response.ok && !abort.signal.aborted) setInspectionItems(await response.json());
      } catch { /* Uma falha temporária não interrompe a navegação. */ }
    }
    void refreshInspections();
    const timer=setInterval(refreshInspections,60000);
    window.addEventListener("focus",refreshInspections);
    window.addEventListener("notices-changed",refreshInspections);
    return ()=>{abort.abort();clearInterval(timer);window.removeEventListener("focus",refreshInspections);
      window.removeEventListener("notices-changed",refreshInspections);};
  },[inspections,userId,path]);
  useEffect(() => {
    if(!maintenance) return;
    const abort = new AbortController();
    let sound: AudioContext | undefined;
    let previous = "";
    let loading = false;
    function unlock() {
      if (typeof AudioContext !== "undefined") {
        sound ??= new AudioContext();
        void sound.resume();
      }
    }
    document.addEventListener("pointerdown",unlock,{ once:true });
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const response = await fetch("/api/notificacoes",{ cache:"no-store", signal:abort.signal });
        if (!response.ok) { if (response.status === 403) setItems(null); return; }
        const feed: Feed = await response.json();
        if (abort.signal.aborted) return;
        const { notices, events, allowed, today } = feed;
        setItems(notices);
        const signature = JSON.stringify(notices);
        if (previous && previous !== signature && path === "/notificacoes") router.refresh();
        previous = signature;
        const storage = "imogestor:avisos:" + userId;
        let saved={};
        try { saved=JSON.parse(localStorage.getItem(storage) ?? "{}") ?? {}; }
        catch { /* Uma preferência corrompida não deve bloquear o sino. */ }
        const batch=reminders(notices,today,allowed,saved);
        const alerts:string[]=[];
        let beep=false;
        for(const {key,kind,title} of batch.updates){
          const options=events[kind];
          if(options.includes("visual")) alerts.push(title);
          if(options.includes("sound")) beep=true;
          if(options.includes("desktop") && "Notification" in window && Notification.permission==="granted"){
            try { new Notification("Imogestor",{body:title,tag:key}); } catch { /* Avisos do sistema são opcionais. */ }
          }
        }
        localStorage.setItem(storage,JSON.stringify(batch.saved));
        if (alerts.length) setMessage(alerts.slice(0,3).join(" • ") + (alerts.length > 3 ? " • +" + (alerts.length-3) : ""));
        if (beep && sound?.state === "running") {
          const tone = sound.createOscillator(), gain = sound.createGain();
          gain.gain.value = 0.07;
          tone.connect(gain).connect(sound.destination);
          tone.start(); tone.stop(sound.currentTime + 0.2);
        }
      } catch { /* Uma falha temporária não interrompe a navegação. */ }
      finally { loading = false; }
    }
    refreshFeed.current = refresh;
    void refresh();
    const timer = setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    window.addEventListener("notices-changed",refresh);
    return () => {
      abort.abort(); clearInterval(timer);
      window.removeEventListener("focus",refresh);
      window.removeEventListener("notices-changed",refresh);
      document.removeEventListener("pointerdown",unlock);
      void sound?.close();
    };
  },[userId,router,path,maintenance]);
  const count = (items?.filter(n => !n.read).length ?? 0)+inspectionItems.length;
  if (!items && !inspections) return null;
  return <div ref={area} className="relative">
    <button type="button" aria-expanded={open} aria-label={"Notificações, " + count + " não lidas"} onClick={() => { if (!open) refreshFeed.current(); setOpen(!open); }}
      className="relative grid size-10 cursor-pointer place-items-center rounded-full border bg-card text-primary hover:bg-secondary">
      <Bell className="size-5" />
      {count > 0 && <span className="absolute -top-1 -right-1 min-w-5 rounded-full bg-primary px-1 py-0.5 text-xs font-semibold text-white">{count > 99 ? "99+" : count}</span>}
    </button>
    {open && <div className="fixed top-16 right-4 z-40 max-h-[min(75vh,calc(100svh-6rem))] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border bg-card p-3 shadow-xl lg:absolute lg:top-12 lg:right-auto lg:-left-36">
      <h2 className="px-2 py-1 font-semibold">Notificações</h2>
      {!items?.length && !inspectionItems.length && <p className="p-2 text-sm">Nenhuma pendência.</p>}
      {inspectionItems.slice(0,5).map(n=><Link key={n.id} href={"/vistorias/"+n.inspectionId} onClick={()=>setOpen(false)}
        className="block rounded-lg p-2 text-sm hover:bg-secondary"><span className="block text-xs text-muted-foreground">{n.protocol} · Vistoria</span>{n.title}</Link>)}
      {(items??[]).slice(0,5).map(n => <Link key={n.key} href={"/ordens/" + n.id} onClick={() => setOpen(false)}
        className="block rounded-lg p-2 text-sm hover:bg-secondary">
        <span className="block text-xs text-muted-foreground">{n.protocol}{!n.read && " · Não lida"}</span>{n.title}
      </Link>)}
      {maintenance && <Link href="/notificacoes" onClick={() => setOpen(false)} className="mt-2 block rounded-lg bg-primary p-2 text-center text-sm text-white">Central de manutenção</Link>}
      {inspections && <Link href="/vistorias/avisos" onClick={()=>setOpen(false)} className="mt-2 block rounded-lg border p-2 text-center text-sm text-primary">Avisos de vistorias</Link>}
    </div>}
    {message && <div role="status" className="fixed right-4 bottom-4 z-40 flex max-w-[min(24rem,90vw)] items-start gap-3 rounded-xl bg-primary p-4 text-sm text-white shadow-lg">
      <Link href="/notificacoes" onClick={() => setMessage("")}>{message}</Link>
      <button type="button" aria-label="Fechar aviso" onClick={() => setMessage("")}><X className="size-4" /></button>
    </div>}
  </div>;
}
