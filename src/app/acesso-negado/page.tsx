import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { roles } from "@/lib/roles";
import { requireUser } from "@/lib/access";

export const metadata: Metadata = { title: "Acesso negado" };

export default async function ForbiddenPage() {
  await requireUser(roles);

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-10">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Acesso negado</h1>
      <p className="mt-3 text-muted-foreground">Seu perfil não tem permissão para acessar essa área.</p>
      <Link href="/minha-conta" className={buttonVariants({ variant: "outline", className: "mt-6" })}>Voltar à minha conta</Link>
    </main>
  );
}
