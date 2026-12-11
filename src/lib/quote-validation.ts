import { z } from "zod";
import { ticketId } from "@/lib/ticket-validation";
import { approvalTokenSchema } from "@/lib/approval";
import { Prisma } from "@/generated/prisma/client";
import { parseSaoPauloDate, saoPauloDateInput } from "@/lib/tickets";

const money = z.string().trim().regex(/^\d{1,9}(?:[,.]\d{1,2})?$/).transform((value) => new Prisma.Decimal(value.replace(",", ".")));
const days = z.string().regex(/^\d{1,4}$/).transform(Number).pipe(z.number().int().max(3650));
export const quoteSchema = z.object({
  id: ticketId,
  labor: money,
  material: money,
  estimatedDays: days.refine((value) => value > 0),
  warrantyDays: days,
  description: z.string().trim().min(10).max(2000),
}).refine(({ labor, material }) => labor.plus(material).gt(0) && labor.plus(material).lte("9999999999.99"));

export const inviteSchema = z.object({ id: ticketId, provider: ticketId });

export const publishQuoteSchema = z.object({
  id: ticketId,
  quotes: z.array(ticketId).min(1).max(20),
  recipient: z.string().trim().min(3).max(120),
});

const paymentPayer = z.preprocess((value) => value === "" ? undefined : value,
  z.enum(["PROPRIETARIO", "INQUILINO", "CONDOMINIO"]).optional());
const paymentDocument = z.preprocess((value) => value === "" ? undefined : value,
  z.enum(["SEM_DOCUMENTO", "NOTA_FISCAL", "RECIBO"]).optional());
const approvalDate = z.preprocess((value) => value === "" ? undefined : value, z.string().max(10).optional());

export const decideQuoteSchema = z.object({
  token: approvalTokenSchema,
  quote: ticketId,
  decision: z.enum(["aprovar", "recusar"]),
  name: z.string().trim().min(3).max(120),
  reason: z.string().trim().max(1000),
  paymentPayer,
  paymentDocument,
  scheduledStart: approvalDate,
  scheduledEnd: approvalDate,
}).superRefine((value, context) => {
  if (value.decision !== "aprovar") return;
  if (!value.paymentPayer) context.addIssue({ code: "custom", path: ["paymentPayer"], message: "Selecione quem será responsável pelo pagamento." });
  if (!value.paymentDocument) context.addIssue({ code: "custom", path: ["paymentDocument"], message: "Selecione se será necessária nota ou recibo." });

  const start = value.scheduledStart ? parseSaoPauloDate(value.scheduledStart) : null;
  const end = value.scheduledEnd ? parseSaoPauloDate(value.scheduledEnd) : null;
  if (!start) context.addIssue({ code: "custom", path: ["scheduledStart"], message: "Informe uma data de início válida." });
  if (!end) context.addIssue({ code: "custom", path: ["scheduledEnd"], message: "Informe uma data de término válida." });
  if (value.scheduledStart && value.scheduledStart < saoPauloDateInput(new Date())) {
    context.addIssue({ code: "custom", path: ["scheduledStart"], message: "A data de início não pode ser anterior a hoje." });
  }
  if (start && end && end < start) {
    context.addIssue({ code: "custom", path: ["scheduledEnd"], message: "A data de término deve ser igual ou posterior ao início." });
  }
});
