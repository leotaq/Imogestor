import Link from "next/link";
import { getDatabase } from "@/lib/db";
import { activeReview,reviewLabels,reviewOptions,type ReviewPhase } from "@/lib/review-rules";
import { reviewsReady } from "@/lib/technical-review";
import { dateTime } from "@/lib/tickets";
import { ReviewForm } from "./technical-review";

export async function ReviewPanel({id,staff,manage,provider,hasProvider,notify}:{
  id:string;staff:boolean;manage:boolean;provider:boolean;hasProvider:boolean;notify:boolean;
}){
  if(!await reviewsReady()) return null;
  const review=await getDatabase().technicalReview.findUnique({where:{ticketId:id}});
  const phase=review?.phase as ReviewPhase|undefined;
  const active=activeReview(phase);
  if(provider && phase!=="return" && phase!=="reported") return null;
  const options=reviewOptions(phase,!provider,manage,provider,hasProvider);
  return <section className={"mb-5 rounded-xl border bg-card p-4 text-sm "+(active?"border-amber-400":"")}>
    <h2 className="text-lg font-semibold">Revisão técnica</h2>
    {review && phase && <>
      <p className="mt-2 font-medium">{reviewLabels[phase]} · {dateTime.format(review.updatedAt)}</p>
      {!provider && <p className="my-2 break-words">Contestação · {review.reason}</p>}
      {review.outcome && (staff || provider || !active) && <p className="my-2 break-words">Parecer · {review.outcome}</p>}
      {phase==="return" && notify && <Link className="text-primary underline" href={"/ordens/"+id+"/comunicacao?item="+encodeURIComponent(id+":whatsapp:"+review.revision+":review")}>Preparar WhatsApp do prestador</Link>}
    </>}
    <p className="mt-2 text-muted-foreground">A revisão mantém a ordem e o histórico financeiro. Não gera nova cobrança.</p>
    <ReviewForm key={review?.revision??"new"} id={id} revision={review?.revision??""} options={options}/>
  </section>;
}
