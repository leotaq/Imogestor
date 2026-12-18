import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/public-shell";
import { PublicIntakeForm } from "./public-intake-form";

export const metadata: Metadata = { title: "Abrir chamado", robots: { index: false, follow: false } };

export default function OpenPublicTicket() {
  return <PublicShell>
    <header className="mb-5">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Abrir chamado de manutenção</h1>
      <p className="mt-2 text-sm text-muted-foreground">Use o código do imóvel informado pela imobiliária. A equipe vai conferir os dados e entrar em contato.</p>
    </header>
    <Link href="/acompanhar" className="mb-5 inline-block text-sm font-medium text-primary underline">Acompanhar chamados sem login</Link>
    <PublicIntakeForm />
  </PublicShell>;
}
