import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/auth";
import { Brand } from "@/components/brand";
import { Button, buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { internalRoles, roleLabels } from "@/lib/roles";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  const user = await requireUser();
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
      <section className="mt-10 rounded-2xl border border-border bg-card p-6 sm:p-8">
        <h1 className="text-3xl font-semibold tracking-tight">Minha conta</h1>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-sm text-muted-foreground">Nome</dt><dd className="mt-1 font-medium">{user.name}</dd></div>
          {account?.username && <div className="min-w-0"><dt className="text-sm text-muted-foreground">Nome de usuário</dt><dd className="mt-1 break-words">{account.username}</dd></div>}
          {user.email && <div className="min-w-0"><dt className="text-sm text-muted-foreground">E-mail</dt><dd className="mt-1 break-words">{user.email}</dd></div>}
          {account?.phone && <div className="min-w-0"><dt className="text-sm text-muted-foreground">Telefone (WhatsApp)</dt><dd className="mt-1 break-words">{account.phone}</dd></div>}
          <div><dt className="text-sm text-muted-foreground">Perfil</dt><dd className="mt-1 font-medium">{roleLabels[user.role]}</dd></div>
        </dl>
        <Link href={internalRoles.includes(user.role) ? "/gestao" : "/ordens"} className={buttonVariants({ className: "mt-6" })}>
          {internalRoles.includes(user.role) ? "Visão geral" : "Minhas ordens de serviço"}
        </Link>
      </section>
    </main>
  );
}
