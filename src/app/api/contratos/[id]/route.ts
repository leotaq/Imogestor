import { requireUser } from "@/lib/access";
import { contractRoles } from "@/lib/roles";
import { getDatabase } from "@/lib/db";
import { z } from "zod";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await requireUser(contractRoles);
  const { id } = await params;
  const file = z.uuid().safeParse(id).success
    ? await getDatabase().contractFile.findUnique({ where: { id } })
    : null;
  if (!file) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(file.content), {
    headers: {
      "Content-Type": file.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
    },
  });
}
