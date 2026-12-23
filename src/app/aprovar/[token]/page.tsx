import type { Metadata } from "next";
import Image from "next/image";
import { PublicShell } from "@/components/public-shell";
import { getApproval } from "@/lib/approval";
import { getAccountNames } from "@/lib/novabase-catalog";
import { categories, dateTime, saoPauloDateInput, shortDate, urgencies } from "@/lib/tickets";
import { DecisionForm } from "./decision-form";

export const metadata: Metadata = {
  title: "Aprovação de orçamento", robots: { index: false, follow: false }, referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function ApprovalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const approval = await getApproval(token);
  if (!approval) return <PublicShell>
    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Link indisponível</h1>
    <p className="mt-2 text-sm text-muted-foreground">O link expirou ou a decisão já foi registrada. Fale com a imobiliária se precisar de ajuda.</p>
  </PublicShell>;

  const nameOf = await getAccountNames(approval.quotes.map(({ provider }) => provider));
  const quotes = approval.quotes.map((quote) => ({
    id: quote.id, provider: nameOf(quote.provider).name, total: quote.totalCost.toString(),
    labor: quote.laborCost.toString(), material: quote.materialCost.toString(), estimatedDays: quote.estimatedDays,
    warrantyDays: quote.warrantyDays, description: quote.description, status: "ENVIADO_PROPRIETARIO",
  }));

  return <PublicShell>
    <header className="mb-5">
      <p className="mb-2 text-sm font-semibold text-primary">{approval.protocol}</p>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Aprovação de orçamento</h1>
      <p className="mt-2 text-sm text-muted-foreground">Link válido até {approval.approvalExpiresAt ? dateTime.format(approval.approvalExpiresAt) : "a decisão"}.</p>
    </header>
    <section className="mb-5 rounded-xl border bg-card p-4 sm:p-6">
      <h2 className="font-semibold">{categories[approval.category]} · {urgencies[approval.urgency]}</h2>
      <p className="mt-2 text-sm break-words whitespace-pre-wrap">{approval.description}</p>
      {approval.media.length > 0 && <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {approval.media.map(({ url }, index) => {
          const key = url.startsWith("/api/anexos/") ? url.split("/").at(-1) : undefined;
          if (!key) return null;
          const photo = `/api/aprovacao/${token}/${key}`;
          return <a key={url} href={photo} className="relative block aspect-video overflow-hidden rounded-lg bg-secondary">
            <Image src={photo} fill unoptimized className="object-contain" alt={`Foto de abertura ${index + 1}`} />
          </a>;
        })}
      </div>}
    </section>
    <section className="rounded-xl border bg-card p-4 sm:p-6" aria-label="Decisão do aprovador">
      <DecisionForm token={token} quotes={quotes} deadline={saoPauloDateInput(approval.slaDeadline)}
        deadlineLabel={shortDate.format(approval.slaDeadline)} minDate={saoPauloDateInput(new Date())}
        requestedAt={shortDate.format(approval.createdAt)} defaultPayer={approval.responsibility} />
    </section>
  </PublicShell>;
}
