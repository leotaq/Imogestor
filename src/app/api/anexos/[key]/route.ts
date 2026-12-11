import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db";
import { mediaStorage, parseMediaKey } from "@/lib/storage";
import { ticketScope, ticketMediaScope } from "@/lib/ticket-policy";

function getRange(raw: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(raw);
  if (!match || !match[1] && !match[2]) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end ? { start, end } : null;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const notFound = () => new Response("Anexo indisponível.", { status: 404, headers: { "Cache-Control": "no-store" } });
  const { key } = await params;
  const media = parseMediaKey(key);
  if (!media) return notFound();
  const session = await auth();
  if (!session?.user) return notFound();

  const item = await getDatabase().ticketMedia.findFirst({
    where: { id: media.id, url: `/api/anexos/${media.key}`, ticket: ticketScope(session.user), ...ticketMediaScope(session.user) },
    select: { id: true },
  });
  if (!item) return notFound();

  const size = await mediaStorage.size(media.key).catch(() => 0);
  if (!size) return notFound();

  const headers = new Headers({
    "Content-Type": media.mime, "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes",
  });
  const requestedRange = request.headers.get("range");
  if (requestedRange) {
    const range = getRange(requestedRange, size);
    if (!range) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
    headers.set("Content-Length", String(range.end - range.start + 1));
    return new Response(await mediaStorage.read(media.key, range), { headers, status: 206 });
  }

  headers.set("Content-Length", String(size));
  return new Response(await mediaStorage.read(media.key), { headers });
}
