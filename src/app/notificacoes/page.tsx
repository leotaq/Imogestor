import {HrOverview} from "@/components/hr-overview";
import { roleScope } from "@/lib/roles";
import Link from "next/link";
import { Bell, MessageCircle, Star, Check, ArrowUpRight, Clock3 } from "lucide-react";
import { OperationShell } from "@/components/operation-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { requireOverview } from "@/lib/access";
import { assignmentRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { accountIdentity, getAccountNames } from "@/lib/novabase-catalog";
import { noticeFeed } from "@/lib/notices";
import { priorityOf } from "@/lib/notice-rules";
import { dateTime, saoPauloDateInput } from "@/lib/tickets";
import { changeNotice } from "./actions";
import { Settings, SyncBell } from "./settings";

export const metadata = { title: "Central de notificações" };
const field = "grid min-w-0 gap-1 text-xs font-medium";
const control = "h-10 min-w-0 rounded-md border bg-card px-2 text-sm";
const levels = ["Normal","Alta","Prioritária","Emergencial"];
const colors = ["bg-secondary text-primary","bg-amber-50 text-amber-900","bg-orange-100 text-orange-900","bg-red-100 text-red-900"];

export default async function Notifications({searchParams}: {searchParams: Promise<Record<string,string|string[]|undefined>>}) {
  const user = await requireOverview(assignmentRoles);
  if(user.role==="RH")return <HrOverview user={user} section="avisos"/>;
  const feed = await noticeFeed(user);
  if (!feed) return <OperationShell user={user} section="avisos">Central indisponível até a atualização do banco de dados.</OperationShell>;
  const params = new URLSearchParams();
  for (const [key,value] of Object.entries(await searchParams)) {
    if (typeof value === "string" && value && ["aba","gestor","nivel","situacao","de","ate","ordem"].includes(key)) params.set(key,value);
  }
  const get = (key:string) => params.get(key) ?? "";
  const external = get("aba") === "whatsapp";
  const { notices, now, personal, office } = feed;
  const internalCount = notices.filter(n => n.kind !== "whatsapp").length;
  const unread = notices.filter(n => !n.read).length;
  const overdue = notices.filter(n => n.due !== null && n.due <= now).length;
  const managers = new Map(notices.flatMap(n => n.managerId ? [[n.managerId,n.manager] as const] : []));
  const visible = notices.filter(n => {
    const day = saoPauloDateInput(new Date(n.time));
    const situation = get("situacao");
    return (n.kind === "whatsapp") === external &&
      (!get("gestor") || (n.managerId ?? "sem") === get("gestor")) &&
      (!get("nivel") || String(priorityOf(n, now)) === get("nivel")) &&
      (!get("de") || day >= get("de")) && (!get("ate") || day <= get("ate")) &&
      n.protocol.toLowerCase().includes(get("ordem").trim().toLowerCase()) &&
      (!situation || (situation === "lidas" && n.read) || (situation === "novas" && !n.read) ||
        (situation === "atrasadas" && n.due !== null && n.due <= now) || (situation === "marcadas" && n.priority));
  });
  const staff = office ? await getDatabase().user.findMany({ where: { active: true, ...roleScope(assignmentRoles) },
    select: { id: true, ...accountIdentity } }) : [];
  const nameOf = await getAccountNames(staff);
  function tab(whatsapp: boolean) {
    const q = new URLSearchParams(params);
    if (whatsapp) q.set("aba","whatsapp"); else q.delete("aba");
    return "/notificacoes?" + q;
  }
  return <OperationShell user={user} section="avisos">
    <SyncBell version={now} />
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Central de notificações</h1>
        <p className="mt-1 text-sm text-muted-foreground">Resumo de hoje · {dateTime.format(new Date(now))}</p></div>
      <div className="flex flex-wrap gap-2">
        {office && <Link href="/notificacoes/prazos" className={buttonVariants({variant:"outline"})}>Prazos de atendimento</Link>}
        {external && office && <Link href="/notificacoes/modelos" className={buttonVariants({variant:"outline"})}>Modelos de mensagens</Link>}
      <Link href="/vistorias/avisos" className={buttonVariants({variant:"outline"})}>Avisos de vistorias</Link>
      <a href="#preferencias" className={buttonVariants({variant:"outline"})}>Preferências</a></div>
    </header>
    <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-4">
      {([["Não lidas",unread],["Atrasadas",overdue],["Emergências",notices.filter(n => n.kind === "emergency").length]] as const).map(([label,count]) =>
        <div key={label} className="rounded-xl border bg-card px-3 py-4 sm:px-5">
          <div className="mb-2 text-xs font-medium text-muted-foreground sm:text-sm">{label}</div>
          <strong className={count && label !== "Não lidas" ? "text-2xl text-destructive" : "text-2xl text-primary"}>{count}</strong>
        </div>)}
    </div>
    <nav className="mb-3 flex flex-wrap gap-2" aria-label="Tipo de notificação">
      {[false,true].map(whatsapp => <Link key={String(whatsapp)} href={tab(whatsapp)} aria-current={external === whatsapp ? "page" : undefined}
        className={buttonVariants({variant: external === whatsapp ? "default" : "outline",size:"sm"})}>
        {whatsapp ? <MessageCircle /> : <Bell />}{whatsapp ? "WhatsApp pendente" : "Alertas internos"} · {whatsapp ? notices.length - internalCount : internalCount}
      </Link>)}
    </nav>
    <form action="/notificacoes" key={params.toString()} className="grid sm:grid-cols-2 items-end gap-3 rounded-xl border bg-card p-4 md:grid-cols-3 xl:grid-cols-4">
      {external && <input name="aba" value="whatsapp" type="hidden" />}
      <label className={field}>Ordem<input className={control} name="ordem" placeholder="Protocolo" defaultValue={get("ordem")} /></label>
      <label className={field}>Responsável<select className={control} name="gestor" defaultValue={get("gestor")}>
        <option value="">Todos</option><option value="sem">Sem responsável</option>
        {[...managers].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label className={field}>Prioridade<select className={control} name="nivel" defaultValue={get("nivel")}>
        <option value="">Todas</option>{levels.map((l,i) => <option key={l} value={i}>{l}</option>)}
      </select></label>
      <label className={field}>Situação<select className={control} name="situacao" defaultValue={get("situacao")}>
        <option value="">Todas</option><option value="novas">Não lidas</option><option value="lidas">Lidas</option>
        <option value="atrasadas">Atrasadas</option><option value="marcadas">Marcadas com estrela</option>
      </select></label>
      <label className={field}>De<input type="date" className={control} name="de" defaultValue={get("de")} /></label>
      <label className={field}>Até<input type="date" className={control} name="ate" defaultValue={get("ate")} /></label>
      <div className="col-span-2 flex gap-2"><Button>Filtrar</Button><Link className={buttonVariants({variant:"ghost"})}
        href={external ? "/notificacoes?aba=whatsapp" : "/notificacoes"}>Limpar</Link></div>
    </form>
    <p className="my-4 text-sm text-muted-foreground">{external ? "Revise cada mensagem antes de abrir o WhatsApp. A confirmação do envio é manual." : "A leitura é individual. A estrela destaca a pendência para a equipe."}</p>
    <ul className="divide-y rounded-xl border bg-card">
      {!visible.length && <li className="p-8 text-center text-sm text-muted-foreground">Nenhuma notificação nesta seleção.</li>}
      {visible.map(n => {
        const level = priorityOf(n,now);
        return <li key={n.key} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {!n.read && <span className="size-2 rounded-full bg-primary" title="Não lida" />}
              <span className={"rounded-full px-2 py-1 font-medium " + colors[level]}>{levels[level]}</span>
              <span className="text-muted-foreground">{dateTime.format(new Date(n.time))} · {n.manager}</span>
            </div>
            <h2 className="mt-2 break-words font-semibold">{n.title}</h2>
            {n.preparation && <p className="my-1 text-sm font-medium text-amber-800">{n.preparation}</p>}
            <Link className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" href={"/ordens/" + n.id}>{n.protocol}<ArrowUpRight className="size-4" /></Link>
            {n.due !== null && n.due <= now && <span className="ml-3 inline-flex items-center gap-1 text-xs text-destructive"><Clock3 className="size-3" />Prazo vencido</span>}
          </div>
          <form action={changeNotice} className="flex flex-wrap gap-2">
            <input type="hidden" name="key" value={n.key} />
            {n.restored && <Link href={"/ordens/"+n.id+"/comunicacao"} className={buttonVariants({size:"sm"})}>Conferir contatos</Link>}
            {external && <Link href={"/ordens/"+n.id+"/comunicacao?item="+encodeURIComponent(n.key)} className={buttonVariants({size:"sm"})}><MessageCircle/>{n.busy ? "Consultar reserva" : "Preparar mensagem"}</Link>}
            {!n.read && <Button name="op" value="read" variant="outline" size="sm"><Check />Marcar como lida</Button>}
            <Button name="op" value={n.priority ? "unpin":"pin"} variant="outline" size="icon" aria-pressed={n.priority}
              aria-label={n.priority ? "Remover prioridade" : "Marcar como prioritária"}><Star className={n.priority ? "fill-amber-400 text-amber-600":""} /></Button>
          </form>
        </li>;
      })}
    </ul>
    <section id="preferencias" className="mt-7 grid scroll-mt-4 gap-3">
      <h2 className="text-xl font-semibold">Preferências de notificação</h2>
      <Settings config={personal} />
      {office && <Settings config={office} people={staff.map(p => ({id:p.id, name:nameOf(p).name}))} />}
    </section>
  </OperationShell>;
}
