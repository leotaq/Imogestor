import type { Metadata } from "next";
import Link from "next/link";
import { LogOut, UserRound } from "lucide-react";
import { signOut } from "@/auth";
import { RoleSwitcher } from "@/components/role-switcher";
import { Brand } from "@/components/brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { accountRoles, roleDestination, roleLabels, roles } from "@/lib/roles";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  const user = await requireUser(roles);
  const account = await getDatabase().user.findUnique({
    where: { id: user.id }, select: { username: true, phone: true },
  });

  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Brand />
        <form action={async () => {
          "use server";
          await signOut({ redirectTo: "/entrar" });
        }}>
          <Button variant="outline" type="submit"><LogOut aria-hidden="true" /> Sair</Button>
        </form>
      </header>
      <section className="mt-6 rounded-xl border border-border bg-card p-6 sm:p-8">
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight"><UserRound aria-hidden className="text-primary"/>Minha conta</h1>
        <dl className="mt-6 grid gap-5 rounded-lg bg-secondary/60 p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-sm text-muted-foreground">Nome</dt><dd className="mt-1 font-medium">{user.name}</dd></div>
          {account?.username && <div className="min-w-0"><dt className="text-sm text-muted-foreground">Nome de usuário</dt><dd className="mt-1 break-words">{account.username}</dd></div>}
          {user.email && <div className="min-w-0"><dt className="text-sm text-muted-foreground">E-mail</dt><dd className="mt-1 break-words">{user.email}</dd></div>}
          {account?.phone && <div className="min-w-0"><dt className="text-sm text-muted-foreground">Telefone (WhatsApp)</dt><dd className="mt-1 break-words">{account.phone}</dd></div>}
          <div><dt className="text-sm text-muted-foreground">Cargos</dt><dd className="mt-1 font-medium">{accountRoles(user.role,user.roles).map(r=>roleLabels[r]).join(" · ")}</dd></div>
        </dl>
        {user.role==="ADMIN"&&<Link href="/pessoas?grupo=equipe&editar=me" className={buttonVariants({variant:"outline",className:"mt-4"})}>Editar meus cargos</Link>}
        <div className="mt-4 max-w-xs"><RoleSwitcher user={user} /></div>
        <Link href={roleDestination(user.role)} className={buttonVariants({ className: "mt-6" })}>
          {user.role === "GESTOR_CONTRATOS" ? "Contratos" : user.role === "VISTORIADOR" ? "Vistorias" : roleDestination(user.role) === "/gestao" ? "Visão geral" : "Minhas ordens de serviço"}
        </Link>
      </section>
    </main>
  );
}
