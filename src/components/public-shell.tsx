import { LogIn } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";

export function PublicShell({ children }: { children: ReactNode }) {
  return <main className="mx-auto min-h-svh max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-5"><Link href="/entrar" className="inline-flex"><Brand /></Link><Link href="/entrar" className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium text-primary hover:bg-secondary"><LogIn className="size-4" aria-hidden/>Entrar</Link></header>
    {children}
  </main>;
}
