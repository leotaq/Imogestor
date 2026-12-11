import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-10">
      <h1 className="text-3xl font-semibold tracking-tight">Página não encontrada</h1>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>Voltar ao início</Link>
    </main>
  );
}
