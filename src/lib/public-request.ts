import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { getDatabase } from "@/lib/db";
import { OperationError } from "@/lib/ticket-write";

export async function clientIp() {
  const incoming = await headers();
  const name = process.env.TRUSTED_CLIENT_IP_HEADER || "x-forwarded-for";
  const candidates = incoming.get(name)?.split(",") ?? [];
  const ip = candidates.at(-1)?.trim() ?? "";
  return isIP(ip) ? ip : null;
}

export async function limitPublicIntake(ip: string | null) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET indisponível.");
  const key = createHmac("sha256", secret).update(`abertura:${ip ?? "indisponível"}`).digest("hex");
  const expiresAt = new Date(Date.now() + 3_600_000);
  const [result] = await getDatabase().$queryRaw<{ count: number }[]>`
    INSERT INTO "novo_gestor"."PublicIntakeLimit" ("key", "count", "expiresAt") VALUES (${key},1,${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "PublicIntakeLimit"."expiresAt" <= now() THEN 1
        ELSE LEAST("PublicIntakeLimit"."count" + 1, 9) END,
      "expiresAt" = CASE WHEN "PublicIntakeLimit"."expiresAt" <= now() THEN EXCLUDED."expiresAt"
        ELSE "PublicIntakeLimit"."expiresAt" END
    RETURNING "count"
  `;
  if (result.count > 8) throw new OperationError("Você atingiu o limite de tentativas. Tente novamente em uma hora.");
}
