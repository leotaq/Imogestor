import type { ReactNode } from "react";
import Link from "next/link";
import { NoticeBell } from "./notice-bell";
import { RoleSwitcher } from "./role-switcher";
import { switchRole } from "@/app/cargo/actions";
import { FileSignature, ChartColumn, Bell, Menu, Wallet, ArrowUpRight, Building2, CalendarDays, LayoutDashboard, Plus, UserRound, UsersRound, ClipboardCheck, Wrench } from "lucide-react";
import { Brand } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";
import { teamRoles, accountRoles, contractRoles, assignmentRoles, inspectionRoles, internalRoles, managementRoles, roleDestination, roleLabels } from "@/lib/roles";
import { type Actor, managesTickets } from "@/lib/ticket-policy";
import { cn } from "@/lib/utils";

type Section = "agenda" | "contratos" | "indicadores" | "avisos" | "financeiro" | "dashboard" | "lista" | "quadro" | "nova" | "detalhe" | "pessoas" | "imoveis" | "vistorias";

export function OperationShell({ user, section, children }: { user: Actor; section: Section; children: ReactNode }) {
  const hr=user.role==="RH";
  const canNotify = assignmentRoles.includes(user.role);
  const canInspectNotify = inspectionRoles.includes(user.role);
  const available = accountRoles(user.role, user.roles);
  const inspectionRole = inspectionRoles.includes(user.role) ? user.role : available.find(r => inspectionRoles.includes(r));
  const contractRole = hr || contractRoles.includes(user.role) ? user.role : available.find(r=>contractRoles.includes(r));
  const maintenanceRole = !["VISTORIADOR","GESTOR_CONTRATOS"].includes(user.role) ? user.role
    : available.find(r => managementRoles.includes(r)) ?? available.find(r => !["VISTORIADOR","GESTOR_CONTRATOS"].includes(r));
  const navigation = [
    ...(hr || canNotify ? [{ id: "avisos", label: "Notificações", href: "/notificacoes", icon: Bell }] : []),
    ...(hr || internalRoles.includes(user.role) ? [{ id: "dashboard", label: "Visão geral", href: "/gestao", icon: LayoutDashboard }] : []),
    ...(hr || canNotify ? [{id:"indicadores",label:"Indicadores",href:"/indicadores",icon:ChartColumn}] : []),
    ...(inspectionRole ? [{ id: "vistorias", label: "Vistorias", href: "/vistorias", icon: ClipboardCheck, switchTo: inspectionRole, destination: "vistorias" }] : []),
    ...(contractRole ? [{id:"contratos",label:"Contratos",href:"/contratos",icon:FileSignature,switchTo:contractRole,destination:"contratos"}] : []),
    ...(maintenanceRole ? [{ id: "lista", label: "Manutenções", href: "/ordens", icon: Wrench, switchTo: maintenanceRole, destination: "manutencoes" }] : []),
    ...(teamRoles.includes(user.role) ? [{ id: "agenda", label: "Agenda Geral", href: "/agenda", icon: CalendarDays }] : []),
    ...(hr ? [{ id: "imoveis", label: "Imóveis", href: "/imoveis", icon: Building2 }] : managesTickets(user) ? [{ id: "financeiro", label: "Financeiro", href: "/financeiro", icon: Wallet }, { id: "imoveis", label: "Imóveis", href: "/imoveis", icon: Building2 }] : []),
    ...(hr || internalRoles.includes(user.role) ? [{ id: "pessoas", label: "Pessoas", href: "/pessoas", icon: UsersRound }] : []),
  ];

  const active = section === "quadro" || section === "nova" || section === "detalhe" ? "lista" : section;
  const links = navigation.map((item) => {
    const { id, label, href, icon: Icon } = item;
    if ("switchTo" in item && item.switchTo !== user.role) {
      return <form key={id} action={switchRole}>
        <input type="hidden" name="role" value={item.switchTo} />
        <input type="hidden" name="destination" value={item.destination} />
        <button className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground lg:gap-3">
          <Icon className="size-4" aria-hidden="true" />{label}
        </button>
      </form>;
    }
    return (
    <Link key={id} href={href} aria-current={active === id ? "page" : undefined} className={cn(
      "flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring lg:gap-3",
      active === id ? "bg-secondary font-semibold text-primary shadow-[inset_3px_0_0_var(--primary)]" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
    )}>
      <Icon className="size-[18px]" aria-hidden="true" /> {label}
    </Link>
  );
  });
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="border-b bg-card lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-4 lg:pt-6 lg:pb-5">
          <Link href={roleDestination(user.role)} aria-label="Novo Gestor, início">
            <Brand />
          </Link>
          {(canNotify || canInspectNotify) && <div className="ml-auto mr-2 lg:mr-0"><NoticeBell userId={user.id} maintenance={canNotify} inspections={canInspectNotify} /></div>}
          <Link href="/minha-conta" aria-label="Minha conta" className={buttonVariants({ variant: "outline", size: "icon", className: "lg:hidden" })}>
            <UserRound aria-hidden="true" />
          </Link>
        </div>
        <details className="mx-4 mb-3 rounded-lg bg-secondary lg:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium text-primary">
            <Menu className="size-4" aria-hidden="true" /> Menu
            <span className="ml-auto">{navigation.find(item => item.id === active)?.label}</span>
          </summary>
          <nav aria-label="Área operacional" className="grid gap-1 rounded-b-lg border bg-card p-2 sm:grid-cols-2">{links}</nav>
          <div className="p-3"><RoleSwitcher user={user} /></div>
        </details>
        <nav aria-label="Área operacional" className="hidden min-h-0 flex-col gap-1 overflow-y-auto px-4 pb-3 lg:flex">
          {[
            { title: "Acompanhamento", ids: ["dashboard","agenda","avisos","indicadores"] },
            { title: "Serviços", ids: ["vistorias","contratos","lista"] },
            { title: "Gestão", ids: ["financeiro","imoveis","pessoas"] },
          ].map(group=>{
            const items=group.ids.flatMap(id=>links.filter(link=>link.key===id));
            return items.length ? <div key={group.title} className="mb-3 grid gap-0.5">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group.title}</p>
              {items}
            </div> : null;
          })}
        </nav>
        <div className="mt-auto hidden max-h-[42vh] shrink-0 space-y-3 overflow-y-auto border-t p-4 lg:block">
          <RoleSwitcher user={user} />
          <Link href="/minha-conta" className="flex items-center gap-3 rounded-lg p-2 hover:bg-secondary">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary font-semibold text-primary">
              {user.name?.trim().charAt(0).toUpperCase() ?? <UserRound className="size-4" aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-xs text-muted-foreground">{roleLabels[user.role]}</span>
            </span>
            <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </Link>
        </div>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-[100rem] p-4 sm:p-7 lg:px-9 lg:py-8">
        {children}
      </main>
    </div>
  );
}

export function NewTicketLink() {
  return <Link href="/ordens/nova" className={buttonVariants({ className: "h-10 px-4" })}>
    <Plus aria-hidden="true" /> Nova ordem
  </Link>;
}
