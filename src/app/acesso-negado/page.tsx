import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";

export const metadata: Metadata = { title: "Acesso negado" };

export default async function ForbiddenPage() {
  await requireUser();

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-10">
      <h1 className="text-3xl font-semibold tracking-tight">Acesso negado</h1>
      <p className="mt-3 text-muted-foreground">Seu perfil não tem permissão para acessar essa área.</p>
      <Link href="/minha-conta" className={buttonVariants({ variant: "outline", className: "mt-6" })}>Voltar à minha conta</Link>
    </main>
  );
}
