import { warrantyClaims } from "@/lib/warranty";
import { internalOrders } from "@/lib/internal-orders";
import { createElement } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import sharp from "sharp";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db";
import { accountIdentity, getAccountNames } from "@/lib/novabase-catalog";
import { getTicket } from "@/lib/ticket-queries";
import { canReadReport, managesTickets } from "@/lib/ticket-policy";
import { mediaStorage, parseMediaKey } from "@/lib/storage";
import { ticketId } from "@/lib/ticket-validation";
import { categories, paymentDocuments, propertyAddress, responsibilities, urgencies } from "@/lib/tickets";
import { reportHistory } from "@/lib/laudo-history";
import { repairsReady } from "@/lib/owner-repair";
import { LaudoDocument, type LaudoData, type LaudoPhoto } from "@/lib/laudo";

export const runtime = "nodejs";
const maxPhotosPerStage = 8;

async function reportPhoto(url: string, stage: LaudoPhoto["stage"]): Promise<LaudoPhoto | null> {
  const key = url.startsWith("/api/anexos/") ? url.split("/").at(-1) : undefined;
  if (!key || parseMediaKey(key)?.type !== "IMAGE") return null;

  try {
    const size = await mediaStorage.size(key);
    if (!size || size > 10 * 1024 * 1024) return null;
    const source = await new Response(await mediaStorage.read(key)).arrayBuffer();
    const src = await sharp(source, { limitInputPixels: 40_000_000 })
      .autoOrient().resize({ width: 960, height: 720, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
    return { src, stage };
  } catch {
    return null;
  }
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const notFound = () => new Response("Laudo indisponível.", { status: 404, headers: { "Cache-Control": "no-store" } });
  const id = ticketId.safeParse((await params).id);
  if (!id.success) return notFound();
  const session = await auth();
  if (!session?.user || !canReadReport(session.user)) return notFound();

  const ticket = await getTicket(session.user, id.data);
  if (!ticket || ticket.status !== "FINALIZADO") return notFound();
  const internal = (await internalOrders([ticket.id])).has(ticket.id);

  const claim=(await warrantyClaims([ticket.id])).get(ticket.id);
  const management = managesTickets(session.user);
  const repair = await repairsReady() ? await getDatabase().ownerRepair.findFirst({
    where: { ticketId: ticket.id, phase: "done" },
    select: { owner: true, deadline: true, photoIds: true },
  }) : null;
  const approved = repair ? null : await getDatabase().quote.findFirst({
    where: { ticketId: ticket.id, status: "APROVADO" },
    orderBy: [{ approvedAt: "desc" }, { id: "desc" }], include: { provider: { select: accountIdentity } },
  });
  const nameOf = await getAccountNames(approved ? [approved.provider] : []);
  const before = ticket.media.filter(({ fileType, stage }) => fileType === "IMAGE" && stage === "EXECUCAO_ANTES");
  const after = ticket.media.filter(({ fileType, stage }) => fileType === "IMAGE" && stage === "EXECUCAO_DEPOIS");
  // Prefer the photos submitted for the validated completion, even after multiple attempts.
  const order = new Map(repair?.photoIds.map((id,i) => [id,i]));
  if (order.size) after.sort((a,b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
  const photos = (await Promise.all([
    ...before.slice(0, maxPhotosPerStage).map(({ url }) => reportPhoto(url, "Antes")),
    ...after.slice(0, maxPhotosPerStage).map(({ url }) => reportPhoto(url, "Depois")),
  ])).filter((value) => value !== null);

  const data: LaudoData = {
    claim:claim ? {protocol:claim.protocol,provider:ticket.assignedProvider?.name ?? "Prestador original"} : undefined,
    repair: repair ? { owner: management ? repair.owner : null, deadline: repair.deadline } : null,
    protocol: ticket.protocol, propertyCode: ticket.property.code,
    address: propertyAddress(ticket.property.address, ticket.property.city, ticket.property.state),
    category: categories[ticket.category], urgency: urgencies[ticket.urgency], description: ticket.description,
    requesterLabel: internal ? "Origem" : ticket.requesterType === "PROPRIETARIO" ? "Proprietário" : "Inquilino",
    requester: internal ? "Ordem interna · Gestão de locações" : ticket.requester.name, createdAt: ticket.createdAt, finalizedAt: ticket.finalizedAt,
    scheduledStartAt: ticket.scheduledStartAt ?? ticket.scheduledAt, scheduledEndAt: ticket.scheduledEndAt ?? ticket.scheduledAt,
    paymentPayer: ticket.paymentPayer ? responsibilities[ticket.paymentPayer] : "A definir",
    paymentDocument: ticket.paymentDocument ? paymentDocuments[ticket.paymentDocument] : "A definir",
    paymentPaidAt: ticket.paymentPaidAt,
    responsibility: claim ? "Garantia do prestador" : ticket.responsibility ? responsibilities[ticket.responsibility] : "A definir",
    quote: approved ? {
      provider: nameOf(approved.provider).name, description: approved.description,
      labor: Number(approved.laborCost), material: Number(approved.materialCost), total: Number(approved.totalCost),
      estimatedDays: approved.estimatedDays, warrantyDays: approved.warrantyDays,
      approvedAt: approved.approvedAt, approvedBy: approved.approvedBy,
      ip: managesTickets(session.user) ? approved.approvalIp : null,
    } : null,
    logs: reportHistory(ticket.logs, management),
    photos, omittedPhotos: before.length + after.length - photos.length,
  };
  const pdf = await renderToBuffer(createElement(LaudoDocument, { data }) as Parameters<typeof renderToBuffer>[0]);
  const filename = `laudo-${ticket.protocol.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`;
  return new Response(new Uint8Array(pdf), { headers: {
    "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
