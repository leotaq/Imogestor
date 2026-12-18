import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { PublicShell } from "@/components/public-shell";
import { TrackingForm } from "./tracking-form";

export const metadata: Metadata = { title: "Acompanhar chamados", robots: { index: false, follow: false } };

export default function TrackingPage() {
  return <PublicShell>
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Acompanhar chamados</h1>
      <p className="mt-2 mb-5 text-sm text-muted-foreground">Consulte todos os chamados em aberto com o telefone e o CPF informados na abertura. Você não precisa de conta nem de protocolo.</p>
      <TrackingForm />
      <nav className="mt-6 flex flex-wrap justify-between gap-4 text-sm font-medium text-primary">
        <Link href="/entrar" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft className="size-4" />Voltar para a entrada</Link>
        <Link href="/abrir-chamado" className="inline-flex items-center gap-1 hover:underline"><Plus className="size-4" />Abrir chamado</Link>
      </nav>
    </div>
  </PublicShell>;
}
