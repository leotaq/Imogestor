import { whatsappPhoneSchema } from "@/lib/credentials";
import { z } from "zod";
import { categories, queues, parseSaoPauloDate, responsibilities, statuses, urgencies } from "@/lib/tickets";

export const ticketId = z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const categoryEnum = z.enum(Object.keys(categories) as (keyof typeof categories)[]);
const urgencyEnum = z.enum(Object.keys(urgencies) as (keyof typeof urgencies)[]);
const statusEnum = z.enum(Object.keys(statuses) as (keyof typeof statuses)[]);
const responsibilityEnum = z.enum(Object.keys(responsibilities) as (keyof typeof responsibilities)[]);
const requesterTypeEnum = z.enum(["PROPRIETARIO", "INQUILINO"]);
export const createTicketSchema = z.object({
  propertyId: ticketId,
  requesterType: requesterTypeEnum,
  requesterName: z.string().trim().min(3).max(120),
  requesterContact: whatsappPhoneSchema,
  contactId: z.union([z.uuid(), z.literal("")]).optional(),
  category: categoryEnum,
  urgency: urgencyEnum,
  description: z.string().trim().min(15, "Descreva o problema com pelo menos 15 caracteres.").max(4000),
});

export const ticketFilters = z.object({
  fila: z.enum(Object.keys(queues) as (keyof typeof queues)[]).optional().catch(undefined),
  dia: z.string().refine((s) => Boolean(parseSaoPauloDate(s))).optional().catch(undefined),
  contato: z.uuid().optional().catch(undefined),
  gestor: z.enum(["eu", "sem"]).optional().catch(undefined),
  escopo: z.literal("minhas").optional().catch(undefined),
  q: z.string().trim().max(120).catch("").default(""),
  status: statusEnum.optional().catch(undefined),
  urgency: urgencyEnum.optional().catch(undefined),
  category: categoryEnum.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(100000).catch(1).default(1),
  view: z.enum(["lista", "quadro"]).catch("lista").default("lista"),
});

export const transitionSchema = z.object({
  id: ticketId,
  from: statusEnum,
  to: statusEnum,
  reason: z.string().trim().max(1000),
});

export const triageSchema = z.object({
  id: ticketId,
  responsibility: responsibilityEnum,
  providerId: z.union([ticketId, z.literal("")]),
});

export const auditSchema = z.object({
  id: ticketId, body: z.string().trim().min(3).max(2000), internal: z.boolean(),
});

export const uploadStage = z.enum(["ABERTURA", "EXECUCAO_ANTES", "EXECUCAO_DEPOIS"]);
const maxFiles = 5;
const maxFileBytes = 10 * 1024 * 1024;
const maxTotalBytes = 25 * 1024 * 1024;
export const mediaAccept = "image/jpeg,image/png,image/webp,video/mp4,video/webm";

export const uploadsSchema = z.array(z.file().min(1).max(maxFileBytes)).max(maxFiles)
  .refine((files) => files.reduce((total, file) => total + file.size, 0) <= maxTotalBytes);
