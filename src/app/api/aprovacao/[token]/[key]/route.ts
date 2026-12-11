import { approvalTokenSchema, approvalWhere } from "@/lib/approval";
import { getDatabase } from "@/lib/db";
import { mediaStorage, parseMediaKey } from "@/lib/storage";

export async function GET(_: Request, { params }: { params: Promise<{ token: string; key: string }> }) {
  const { token, key } = await params;
  const media = parseMediaKey(key);
  const notFound = () => new Response("Anexo indisponível.", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!approvalTokenSchema.safeParse(token).success || media?.type !== "IMAGE") return notFound();

  const attachment = await getDatabase().ticketMedia.findFirst({
    where: {
      id: media.id, url: `/api/anexos/${media.key}`, stage: "ABERTURA",
      fileType: "IMAGE", ticket: approvalWhere(token),
    }, select: { id: true },
  });
  if (!attachment) return notFound();

  const size = await mediaStorage.size(key).catch(() => 0);
  if (!size) return notFound();
  return new Response(await mediaStorage.read(key), { headers: {
    "Content-Type": media.mime, "Content-Length": String(size), "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
  } });
}
