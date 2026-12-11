"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-10">
      <h1 className="text-3xl font-semibold tracking-tight">Não foi possível carregar a página</h1>
      <Button className="mt-6" type="button" onClick={reset}>Tentar novamente</Button>
    </main>
  );
}
