import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Brand } from "@/components/brand";
import { LoginForm } from "./login-form";
import Link from "next/link";
import { invitationDestination, invitationIdSchema } from "@/lib/invitation-path";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ convite?: string }> }) {
  const invitation = invitationIdSchema.safeParse((await searchParams).convite).data;
  const session = await auth();
  if (session?.user) redirect(invitationDestination(invitation));

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-10 px-5 py-8 sm:px-10 lg:grid lg:grid-cols-[1fr_27rem] lg:items-center lg:gap-16 lg:py-14">
      <section className="flex flex-col justify-between gap-9 lg:min-h-112 lg:rounded-3xl lg:bg-[#14392b] lg:p-11 lg:text-white">
        <Brand />
        <div className="hidden lg:block">
          <div className="mb-7 h-px w-11 bg-[#a9d9bd]" />
          <p className="max-w-md text-5xl leading-[1.08] font-semibold tracking-tight">Manutenções e vistorias</p>
          <p className="mt-5 max-w-sm text-base leading-7 text-emerald-50">Acompanhe os chamados, a agenda de visitas e o histórico dos imóveis.</p>
        </div>
      </section>
      <section aria-labelledby="entrar-titulo" className="w-full self-start rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-9 lg:self-center">
        <h1 id="entrar-titulo" className="text-2xl font-semibold tracking-tight sm:text-3xl">Entrar na sua conta</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {invitation ? "Entre com a conta convidada para abrir a ordem e consultar a cotação." : "Use seu nome de usuário, e-mail ou telefone com DDD e sua senha."}
        </p>
        <LoginForm invitation={invitation} />
        <nav className="mt-5 grid gap-3 border-t pt-5 text-sm font-medium text-primary">
          <Link href="/abrir-chamado" className="hover:underline">Abrir chamado de manutenção</Link>
          <Link href="/acompanhar" className="hover:underline">Acompanhar chamados sem login</Link>
        </nav>
      </section>
    </main>
  );
}
