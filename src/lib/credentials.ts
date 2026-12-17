import { z } from "zod";
import { parsePhoneNumberFromString } from "libphonenumber-js";

export const minPasswordLength = 4;
export const maxPasswordLength = 128;

export const newPasswordSchema = z.string().min(minPasswordLength).max(maxPasswordLength);

export const emailSchema = z.string().trim().max(254).toLowerCase().pipe(z.email());

export const whatsappPhoneSchema = z.string().trim().max(40).transform((value, context) => {
  const number = parsePhoneNumberFromString(value, { defaultCountry: "BR", extract: false });
  const missingBrazilianAreaCode = number?.countryCallingCode === "55"
    && ![10, 11].includes(number.nationalNumber.length);
  if (!number?.isValid() || number.ext || number.number.length < 9 || missingBrazilianAreaCode) {
    context.issues.push({ code: "custom", input: value, message: "Informe um telefone válido com DDD." });
    return z.NEVER;
  }
  return number.number;
});

export const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9._-]{2,39}$/);

export function loginKey(identifier: string) {
  if (identifier.includes("@")) return { email: identifier };
  if (identifier.startsWith("+")) return { phone: identifier };
  return { username: identifier };
}

export const loginIdentifierSchema = z.string().trim().max(254).transform((value, context) => {
  const email = emailSchema.safeParse(value);
  if (email.success) return email.data;
  const username = usernameSchema.safeParse(value);
  if (username.success) return username.data;
  const phone = whatsappPhoneSchema.safeParse(value);
  if (phone.success) return phone.data;
  context.issues.push({ code: "custom", input: value, message: "Informe seu nome de usuário, e-mail ou telefone com DDD." });
  return z.NEVER;
});

export const loginSchema = z.object({
  identifier: loginIdentifierSchema,
  password: z
    .string()
    .min(1, "Informe sua senha.")
    .max(maxPasswordLength, `A senha pode ter até ${maxPasswordLength} caracteres.`),
});

export type LoginInput = z.input<typeof loginSchema>;
