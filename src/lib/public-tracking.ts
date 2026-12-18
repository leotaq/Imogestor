import { createHmac } from "node:crypto";
import { z } from "zod";
import { whatsappPhoneSchema } from "@/lib/credentials";

function validCpf(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (length: number) => [...cpf.slice(0, length)].reduce(
    (sum, current, index) => sum + Number(current) * (length + 1 - index), 0,
  ) * 10 % 11 % 10;
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

export const trackingIdentity = z.object({
  cpf: z.string().max(20).transform((value) => value.replace(/[.\s-]/g, "")).refine(validCpf),
  phone: whatsappPhoneSchema,
});

export function trackingKey({ phone, cpf }: z.infer<typeof trackingIdentity>) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Verificação indisponível.");
  return createHmac("sha256", secret).update("chamados:v1:" + phone + ":" + cpf).digest("hex");
}
