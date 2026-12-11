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

const loginIdentifierSchema = z.string().trim().max(254).transform((value, context) => {
  const email = emailSchema.safeParse(value);
  if (email.success) return email.data;
  const phone = whatsappPhoneSchema.safeParse(value);
  if (phone.success) return phone.data;
  context.issues.push({ code: "custom", input: value, message: "Informe um e-mail ou telefone com DDD válido." });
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
