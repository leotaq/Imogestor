import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, LockKeyhole } from "lucide-react";
import type { ReactNode } from "react";
import { OrderManagement } from "@/components/order-management";
import { OperationShell } from "@/components/operation-shell";
import { AttachmentForm, NoteForm, PaymentForm, StatusForm, TriageForm } from "@/components/order-forms";
import { StatusBadge, UrgencyBadge } from "@/components/ticket-display";
import { requireUser } from "@/lib/access";
import { getDatabase } from "@/lib/db";
import { attachmentStagesFor, canReadReport, managesTickets, transitionChoices } from "@/lib/ticket-policy";
import { ContactEditor } from "@/app/pessoas/contact-editor";
import { DocumentUpload } from "@/app/financeiro/document-form";
import { FinancialFiles } from "@/components/financial-files";
import { documentLog, fileSelection, providerDocumentScope, received } from "@/lib/finance";
import { getTicket } from "@/lib/ticket-queries";
import { categories, closedStatuses, dateTime, mediaStages, paymentDocuments, propertyAddress, requesterTypes, responsibilities, shortDate } from "@/lib/tickets";
import { ticketId } from "@/lib/ticket-validation";
import { getTicketQuotes } from "@/lib/ticket-quotes";
import { InviteForm, ProviderQuoteForm, PublishQuoteForm, QuoteCard } from "@/components/quote-forms";
import { accountIdentity, getAccountNames } from "@/lib/novabase-catalog";
import { buttonVariants } from "@/components/ui/button";
import { getProviderInvitations } from "@/lib/provider-invitations";
import { ProviderInvitationList } from "@/components/provider-invitation-list";

export const metadata: Metadata = { title: "Detalhes da ordem de serviço" };

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
    <h2 className="mb-4 text-lg font-semibold tracking-tight">{title}</h2>{children}
  </section>;
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-0.5 text-sm font-medium break-words">{value}</dd></div>;
}

export default async function TicketDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const result = ticketId.safeParse((await params).id);
  if (!result.success) notFound();
  const ticket = await getTicket(user, result.data);
  if (!ticket) notFound();

  const staff = managesTickets(user);
  const invitedOnly = user.role === "PRESTADOR" && ["EM_COTACAO", "AGUARDANDO_APROVACAO"].includes(ticket.status);
  const closed = closedStatuses.includes(ticket.status);
  const destinations = transitionChoices(user, ticket);
  const scheduledStartAt = ticket.scheduledStartAt ?? ticket.scheduledAt;
  const scheduledEndAt = ticket.scheduledEndAt ?? ticket.scheduledAt;
  const canUpdatePayment = (user.role === "SOLICITANTE" && ticket.requesterId === user.id) ||
    (user.role === "PRESTADOR" && ticket.assignedProviderId === user.id);
  const [providerRows, quotes, invitationsState] = await Promise.all([
    staff && !closed ? getDatabase().user.findMany({
      where: { role: "PRESTADOR", OR: [{ active: true }, { id: ticket.assignedProviderId ?? "" }] },
      select: { id: true, active: true, ...accountIdentity }, orderBy: { name: "asc" },
    }) : [],
    getTicketQuotes(user, ticket.id),
    staff ? getProviderInvitations(ticket.id, ticket.protocol) : { invitations: [], open: false },
  ]);
  const { invitations, open: invitationsOpen } = invitationsState;
  const nameOf = await getAccountNames(providerRows);
  const alreadyInvited = new Set(invitations.map((invitation) => invitation.providerId));
  const availableProviders = providerRows.filter((provider) => provider.active && !alreadyInvited.has(provider.id))
    .map((provider) => ({ id: provider.id, name: nameOf(provider).name }));
  const providers = providerRows.map((provider) => ({ id: provider.id, name: nameOf(provider).name }));
  const publishable = quotes.filter((quote) => quote.status === "PENDENTE" || quote.status === "ENVIADO_PROPRIETARIO");
  const attachmentStages = attachmentStagesFor(user, ticket);
  const fiscal = (staff || user.role === "PRESTADOR") && (ticket.paymentDocument === "NOTA_FISCAL" || ticket.paymentDocument === "RECIBO")
    ? await getDatabase().ticket.findFirst({
        where: { id: ticket.id, ...(staff ? {} : providerDocumentScope(user.id)) },
        select: {
          documents: { where: staff ? {} : { providerId: user.id }, select: fileSelection, orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
          logs: { where: documentLog, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { id: true, action: true } },
        },
      }) : null;
  const lastEvent = fiscal?.logs[0];
  const showPayment = !invitedOnly && user.role !== "ATENDENTE";

  return (
    <OperationShell user={user} section="detalhe">
      <Link href="/ordens" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Ordens de serviço
      </Link>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{ticket.protocol}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{ticket.property.title} · {categories[ticket.category]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {staff && <OrderManagement canDelete={user.role === "ADMIN"} order={{
            id: ticket.id, version: ticket.updatedAt.toISOString(), protocol: ticket.protocol,
            property: ticket.property.code, description: ticket.description, category: ticket.category,
            urgency: ticket.urgency, name: ticket.requesterName ?? "", phone: ticket.requesterContact ?? "", kind: ticket.requesterType,
          }} />}
          <StatusBadge status={ticket.status} /><UrgencyBadge urgency={ticket.urgency} />
          {ticket.status === "FINALIZADO" && canReadReport(user) && <a href={`/api/ordens/${ticket.id}/laudo`} className={buttonVariants({ variant: "outline" })}>
            <FileText aria-hidden="true" /> Baixar laudo
          </a>}
        </div>
      </header>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(16rem,1fr)]">
        <div className="space-y-5">
          <Panel title="Descrição">
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{ticket.description}</p>
            <dl className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-2">
              <Detail label="Imóvel" value={[ticket.property.code, propertyAddress(ticket.property.address, ticket.property.city, ticket.property.state)].filter(Boolean).join(" · ")} />
              {!invitedOnly && <Detail label={ticket.requesterType ? requesterTypes[ticket.requesterType] : "Inquilino"} value={ticket.requester.name} />}
              {ticket.requesterContact && <Detail label="WhatsApp de contato" value={ticket.requesterContact} />}
              {staff && <div className="sm:col-span-2">{ticket.contactId
                ? <Link href={"/ordens?contato=" + ticket.contactId} className="text-sm font-medium text-primary underline">Ver ordens deste contato</Link>
                : <ContactEditor ticket={ticket.id} kind={ticket.requesterType ?? undefined} name={ticket.requesterName ?? undefined} phone={ticket.requesterContact ?? undefined} />}</div>}
              <Detail label="Abertura" value={dateTime.format(ticket.createdAt)} />
              {ticket.openedBy && <Detail label="Registrada por" value={ticket.openedBy} />}
              <Detail label="Prazo SLA" value={dateTime.format(ticket.slaDeadline)} />
              <Detail label="Responsabilidade" value={ticket.responsibility ? responsibilities[ticket.responsibility] : "A definir"} />
              {!invitedOnly && <Detail label="Prestador" value={ticket.assignedProvider?.name ?? "A definir"} />}
              {!invitedOnly && <Detail label="Período do serviço" value={scheduledStartAt
                ? `${shortDate.format(scheduledStartAt)}${scheduledEndAt && scheduledEndAt.getTime() !== scheduledStartAt.getTime() ? ` a ${shortDate.format(scheduledEndAt)}` : ""}`
                : "A definir na aprovação"} />}
              {showPayment && <Detail label="Responsável pelo pagamento" value={ticket.paymentPayer ? responsibilities[ticket.paymentPayer] : "A definir na aprovação"} />}
              {showPayment && <Detail label="Nota ou recibo" value={ticket.paymentDocument ? paymentDocuments[ticket.paymentDocument] : "A definir na aprovação"} />}
              {showPayment && <Detail label="Pagamento" value={ticket.paymentPaidAt
                ? `Pago em ${dateTime.format(ticket.paymentPaidAt)}`
                : ticket.status === "CONCLUIDO_VALIDACAO" ? "Pendente"
                  : ticket.status === "FINALIZADO" ? "Não registrado neste histórico" : "Aguardando término do serviço"} />}
              {staff && ticket.sourcePropertyId && <div className="sm:col-span-2"><Link className="text-sm font-medium text-primary hover:underline" href={`/imoveis/${ticket.sourcePropertyId}`}>Ver ficha do imóvel</Link></div>}
            </dl>
          </Panel>
          {(staff || quotes.length > 0 || ticket.status === "EM_COTACAO" && user.role === "PRESTADOR") && <Panel title="Orçamentos">
            {staff && publishable.length > 1 && <p className="mb-3 text-sm font-medium text-primary">Compare os valores, os prazos e a garantia. Os menores valores aparecem primeiro.</p>}
            {quotes.length > 0 && <div className="mb-4 grid gap-3 sm:grid-cols-2">{quotes.map((quote) => <QuoteCard key={quote.id} quote={quote} />)}</div>}
            {ticket.status === "EM_COTACAO" && user.role === "PRESTADOR" && <ProviderQuoteForm id={ticket.id} quote={quotes.find((quote) => quote.status === "PENDENTE")} />}
            {staff && <div className="mb-4 space-y-4">
              {invitationsOpen && (availableProviders.length > 0
                ? <InviteForm id={ticket.id} providers={availableProviders} />
                : <p className="text-sm text-muted-foreground">Nenhum prestador disponível para um novo convite.{" "}
                  {user.role === "ADMIN" && <Link href="/pessoas?grupo=prestadores" className="font-medium text-primary hover:underline">Gerenciar prestadores</Link>}
                </p>)}
              {ticket.status === "NOVO_CHAMADO" && <p className="text-sm text-muted-foreground">Mova a ordem para Em cotação para gerar convites.</p>}
              <ProviderInvitationList invitations={invitations} />
            </div>}
            {staff && publishable.length > 0 && (ticket.status === "EM_COTACAO" || ticket.status === "AGUARDANDO_APROVACAO") &&
              <PublishQuoteForm id={ticket.id} quotes={publishable} recipient={ticket.approvalRecipient} />}
          </Panel>}
          {fiscal && ticket.paymentDocument && <Panel title={paymentDocuments[ticket.paymentDocument]}>
            <FinancialFiles files={fiscal.documents} action={lastEvent?.action} />
            {staff ? <Link href={"/financeiro#ordem-" + ticket.id} className="mt-2 inline-block text-sm font-medium text-primary underline">Ver no Financeiro</Link>
              : lastEvent?.action !== received && <DocumentUpload key={lastEvent?.id ?? "novo"} id={ticket.id} version={lastEvent?.id ?? ""} replace={Boolean(fiscal.documents.length)} />}
          </Panel>}
          <Panel title="Anexos">
            {ticket.media.length ? <ul className="grid gap-3 sm:grid-cols-2">
              {ticket.media.map(({ id, url, fileType, stage }) => <li key={id} className="overflow-hidden rounded-lg border bg-secondary/35">
                {fileType === "IMAGE" ? <a href={url} target="_blank" rel="noreferrer" className="relative block aspect-video">
                  <Image src={url} unoptimized alt={`Foto · ${mediaStages[stage]}`} fill className="object-contain" />
                </a> : fileType === "VIDEO" ? <video src={url} controls preload="metadata" aria-label={`Vídeo · ${mediaStages[stage]}`} className="aspect-video w-full bg-black" />
                  : <a href={url} className="flex items-center gap-2 p-3 text-sm text-primary hover:underline"><FileText className="size-4" aria-hidden="true" /> Abrir documento</a>}
                <p className="px-3 py-2 text-xs font-medium text-muted-foreground">{mediaStages[stage]}</p>
              </li>)}
            </ul> : <p className="text-sm text-muted-foreground">Nenhum anexo registrado.</p>}
            {attachmentStages.length > 0 && <div className="mt-4"><AttachmentForm id={ticket.id} stages={attachmentStages} /></div>}
          </Panel>
          {!invitedOnly && <Panel title="Linha do tempo">
            {user.role !== "ATENDENTE" && <NoteForm id={ticket.id} internal={staff} />}
            <ol className="mt-6 space-y-5 border-l pl-4">
              {ticket.logs.map((log) => <li key={log.id} className="relative space-y-1">
                <span className="absolute top-1.5 -left-[1.35rem] size-2.5 rounded-full border-2 border-card bg-primary ring-1 ring-primary/40" aria-hidden="true" />
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  {log.isInternal && <LockKeyhole className="size-3.5" aria-hidden="true" />}{log.action}
                </p>
                <p className="text-xs text-muted-foreground">{dateTime.format(log.createdAt)} · {log.user?.name ?? "Sistema"}</p>
                <p className="text-sm break-words whitespace-pre-wrap">{log.details}</p>
              </li>)}
            </ol>
            {!ticket.logs.length && <p className="mt-4 text-sm text-muted-foreground">Nenhum evento registrado.</p>}
          </Panel>}
        </div>
        {(destinations.length > 0 || staff && !closed || canUpdatePayment && ["CONCLUIDO_VALIDACAO", "FINALIZADO"].includes(ticket.status)) && <div className="row-start-1 space-y-5 xl:col-start-2">
          {destinations.length > 0 && <Panel title="Andamento"><StatusForm key={ticket.status} id={ticket.id} from={ticket.status} destinations={destinations} /></Panel>}
          {canUpdatePayment && ["CONCLUIDO_VALIDACAO", "FINALIZADO"].includes(ticket.status) && <Panel title="Pagamento"><PaymentForm id={ticket.id} paidAt={ticket.paymentPaidAt} /></Panel>}
          {staff && !closed && <Panel title="Triagem">
            <TriageForm key={`${ticket.responsibility}:${ticket.assignedProviderId}`} id={ticket.id}
              responsibility={ticket.responsibility} providerId={ticket.assignedProviderId} providers={providers} />
          </Panel>}
        </div>}
      </div>
    </OperationShell>
  );
}
