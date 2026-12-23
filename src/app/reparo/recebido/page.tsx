import { PublicShell } from "@/components/public-shell";

export const metadata={title:"Solicitação recebida",robots:{index:false,follow:false}};
export default function Received(){
  return <PublicShell>
    <section className="rounded-xl border bg-card p-6 shadow-xs">
      <h1 className="text-2xl font-semibold text-primary">Recebido!</h1>
      <p className="mt-3">O gestor patrimonial vai conferir as informações. Aguarde a confirmação antes de iniciar o serviço ou alterar o prazo.</p>
      <p className="mt-2 text-sm text-muted-foreground">O link usado foi desativado. Você já pode fechar esta página.</p>
    </section>
  </PublicShell>;
}
