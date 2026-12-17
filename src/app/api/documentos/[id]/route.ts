import { z } from "zod";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db";
import { providerDocumentScope } from "@/lib/finance";
import { managesTickets } from "@/lib/ticket-policy";
import { documentStorage } from "@/lib/storage";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const unavailable = () => new Response("Documento indisponível.", {
    status: 404, headers: { "Cache-Control": "private, no-store" },
  });
  const { id } = await params;
  const user = (await auth())?.user;
  if (!z.uuid().safeParse(id).success || !user || (!managesTickets(user) && user.role !== "PRESTADOR")) return unavailable();
  const file = await getDatabase().financialDocument.findFirst({
    where: { id, ...(user.role === "PRESTADOR" ? { providerId: user.id, ticket: providerDocumentScope(user.id) } : { ticket: { deletedAt: null } }) },
    select: { mime: true, kind: true, sizeBytes: true },
  });
  if (!file) return unavailable();
  const blob = await documentStorage.read(id).catch(() => null);
  if (!blob || blob.size !== file.sizeBytes) return unavailable();
  const mode = new URL(request.url).searchParams.has("baixar") ? "attachment" : "inline";
  const extension = file.mime.split("/")[1];
  return new Response(blob, { headers: {
    "Content-Type": file.mime, "Cache-Control": "private, no-store",
    "Content-Disposition": `${mode}; filename="${file.kind.toLowerCase()}-${id}.${extension}"`,
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  } });
}
