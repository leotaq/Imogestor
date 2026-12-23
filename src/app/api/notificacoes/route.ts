import { auth } from "@/auth";
import { noticeFeed } from "@/lib/notices";

export async function GET() {
  const session = await auth();
  const feed = session?.user && await noticeFeed(session.user);
  if (!feed) return new Response(null, { status: 403 });
  const { notices, personal, allowed, today } = feed;
  return Response.json({ notices: notices.map(({ id, key, kind, title, protocol, read }) =>
    ({ id, key, kind, title, protocol, read })), events: personal.events, allowed, today },
    { headers: { "Cache-Control": "private, no-store" } });
}
