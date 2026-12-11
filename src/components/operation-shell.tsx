import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Building2, Columns3, LayoutDashboard, ListChecks, Plus, UserCog, UserRound, UsersRound } from "lucide-react";
import { Brand } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";
import { roleLabels } from "@/lib/roles";
import { type Actor, managesTickets } from "@/lib/ticket-policy";
import { cn } from "@/lib/utils";

type Section = "dashboard" | "lista" | "quadro" | "nova" | "detalhe" | "equipe" | "imoveis" | "usuarios";

export function OperationShell({ user, section, children }: { user: Actor; section: Section; children: ReactNode }) {
  const navigation = [
    ...(managesTickets(user) ? [{ id: "dashboard", label: "Visão geral", href: "/gestao", icon: LayoutDashboard }] : []),
    { id: "lista", label: "Ordens de serviço", href: "/ordens", icon: ListChecks },
    { id: "quadro", label: "Quadro Kanban", href: "/ordens?view=quadro", icon: Columns3 },
    ...(managesTickets(user) ? [{ id: "imoveis", label: "Imóveis", href: "/imoveis", icon: Building2 }] : []),
    ...(managesTickets(user) ? [{ id: "equipe", label: "Equipe", href: "/equipe", icon: UsersRound }] : []),
    ...(managesTickets(user) ? [{ id: "usuarios", label: "Usuários", href: "/usuarios", icon: UserCog }] : []),
  ];

  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="border-b bg-card lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:block lg:px-6 lg:pt-8 lg:pb-6">
          <Link href={managesTickets(user) ? "/gestao" : "/ordens"} aria-label="Novo Gestor, início">
            <Brand />
          </Link>
          <Link href="/minha-conta" aria-label="Minha conta" className={buttonVariants({ variant: "outline", size: "icon", className: "lg:hidden" })}>
            <UserRound aria-hidden="true" />
          </Link>
        </div>
        <nav aria-label="Área operacional" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-4">
          {navigation.map(({ id, label, href, icon: Icon }) => (
            <Link key={id} href={href} aria-current={section === id ? "page" : undefined} className={cn(
              "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring lg:gap-3",
              section === id ? "bg-[#e5efe6] text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}>
              <Icon className="size-4" aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto hidden border-t p-4 lg:block">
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
