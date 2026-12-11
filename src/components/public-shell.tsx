import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";

export function PublicShell({ children }: { children: ReactNode }) {
  return <main className="mx-auto min-h-svh max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
    <header className="mb-6 border-b pb-5"><Link href="/entrar" className="inline-flex"><Brand /></Link></header>
    {children}
  </main>;
}
