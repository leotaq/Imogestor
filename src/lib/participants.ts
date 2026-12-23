import { z } from "zod";
import { whatsappPhoneSchema } from "./credentials";

export const keyHolder = "Responsável pelas chaves";
export const participantKinds=["Gestor de locações","Proprietário","Inquilino","Prestador",keyHolder,"Outro"] as const;
export const participantsSchema=z.array(z.object({
  name:z.string().trim().min(2).max(120).regex(/^[^/\r\n]+$/),
  phone:whatsappPhoneSchema,
  label:z.enum(participantKinds),
})).max(25).refine(list=>new Set(list.map(p=>p.phone+"|"+normalizedName(p.name))).size===list.length);
export type Participant=z.infer<typeof participantsSchema>[number] & {id:string};
export const storedParticipants=z.array(z.object({
  id:z.uuid(),name:z.string(),phone:z.string(),label:z.enum(participantKinds),
}));

function normalizedName(name:string) {
  return name.trim().replace(/\s+/g," ").toLocaleLowerCase("pt-BR");
}

export function sharedContacts(contacts:ReadonlyArray<{phone:string;name:string}>, phone:string) {
  const number=whatsappPhoneSchema.safeParse(phone);
  if (!number.success) return [];
  const matches=contacts.filter(c=>whatsappPhoneSchema.safeParse(c.phone).data===number.data);
  return matches.length>1 ? matches : [];
}
