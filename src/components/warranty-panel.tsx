import { WarrantyAction } from "./warranty-action";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getAccountNames } from "@/lib/novabase-catalog";
import { dateTime } from "@/lib/tickets";
import { warrantyMatches } from "@/lib/warranty";
import { WarrantyReview } from "./warranty-review";

export async function WarrantyPanel({id,contact,canReview,version}:{version?:string;id:string;contact:boolean;canReview:boolean}){
  const now=new Date().getTime();
  const rows=(await warrantyMatches([id],undefined,now)).get(id);
  if (!rows?.length) return null;
  const nameOf=await getAccountNames(rows.map(r=>r.provider));
  const pending=rows.some(r=>!r.reviewed);
  return <section id="garantias" className={"mb-5 rounded-xl border bg-card p-4 text-sm shadow-xs sm:p-5 "+(pending?"border-amber-400":"")}>
    <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <ShieldCheck className={pending?"text-amber-600":"text-primary"}/>{pending?"Possível cobertura de garantia":"Conferência de garantia concluída"}
    </h2>
    <p className="mt-1 text-muted-foreground">Há serviço anterior no mesmo imóvel e na mesma categoria. Confira a cobertura com o prestador antes de pedir outro orçamento.</p>
    <div className="mt-3 grid gap-3 lg:grid-cols-2">
      {rows.map(r=><article key={r.key} className="min-w-0 rounded-lg border bg-secondary/25 p-4 only:col-span-full">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href={"/ordens/"+r.previousId} className="font-semibold text-primary underline">{r.protocol}</Link>
          <span className="rounded-md bg-secondary px-2 py-1 font-medium">{r.reviewed?"Conferida":"Vence em "+dateTime.format(r.ends)}</span>
        </div>
        <p className="my-2 break-words font-medium">{r.description}</p>
        <p>Prestador · {nameOf(r.provider).name}</p>
        <p className="mt-1 text-muted-foreground">{r.days} dias de garantia · {dateTime.format(r.start)} até {dateTime.format(r.ends)}</p>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 font-medium text-primary underline">
          <a href={"/api/ordens/"+r.previousId+"/laudo"}>Baixar laudo anterior</a>
          {contact && <Link href={"/ordens/"+id+"/comunicacao?garantia="+encodeURIComponent(r.quote)}>Consultar pelo WhatsApp</Link>}
        </div>
        {r.reviewed && version && <WarrantyAction id={id} version={version} intent="activate" item={r.key} provider={nameOf(r.provider).name} protocol={r.protocol}/>}
          {canReview && <WarrantyReview id={id} item={r.key} reviewed={r.reviewed}/>}
      </article>)}
    </div>
    <p className="mt-3 text-xs text-muted-foreground">A conferência encerra o alerta. Com a cobertura confirmada, o gestor patrimonial responsável pode acionar a garantia.</p>
  </section>;
}
