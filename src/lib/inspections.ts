import { executives } from "./roles";
import { z } from "zod";
import type { InspectionStatus, InspectionType } from "@/generated/prisma/enums";
import { parseSaoPauloDate, saoPauloDateInput } from "./tickets";
import { visitTime } from "./visits";

export const inspectionTypes: Record<InspectionType,string> = {
  OCUPACAO:"Ocupação", DESOCUPACAO:"Desocupação", REVISTORIA:"Revistoria",
  FOTOGRAFICA:"Fotográfica", CONHECIMENTO:"Conhecimento do imóvel",
};
export const inspectionStatuses: Record<InspectionStatus,string> = {
  SOLICITADA:"Aguardando agendamento", AGENDADA:"Agendada", REAGENDAR:"Reagendamento necessário", REALIZADA:"Realizada", FINALIZADA:"Finalizada", CANCELADA:"Cancelada",
};
export const inspectionTypeValues = Object.keys(inspectionTypes) as [InspectionType,...InspectionType[]];
export const requestSchema=z.object({
  propertyId:z.uuid(), type:z.enum(inspectionTypeValues),
  inspectorId:z.string().trim().max(100).default(""),
  relatedId:z.union([z.uuid(),z.literal("")]).default(""),
  reference:z.string().trim().max(300).default(""),
  instructions:z.string().trim().max(2000).default(""),
  accessNotes:z.string().trim().max(1000).default(""),
  desiredBy:z.string().default(""), keyPickup:z.string().trim().max(250).default(""), accessContact:z.string().trim().max(200).default(""), priority:z.boolean().default(false),
});
export function checkRequest(input:z.infer<typeof requestSchema>,today:string) {
  if(input.desiredBy && (!parseSaoPauloDate(input.desiredBy) || input.desiredBy<today)) return "Informe um prazo válido a partir de hoje.";
  if(input.type==="REVISTORIA" && !input.relatedId && !input.reference) return "Vincule a vistoria anterior ou informe a referência externa.";
  if(input.type!=="REVISTORIA" && (input.relatedId || input.reference)) return "A referência anterior é usada apenas na revistoria.";

}
export function scheduleWindow(day:string,from:string,to:string,now=new Date()) {
  const start=visitTime(day,from), end=visitTime(day,to);
  if(!from || !to || !start || !end || end<=start || day<saoPauloDateInput(now)) return null;
  return {start,end};
}
export function canSeeInspection(actor:{id:string;role:string}, row:{inspectorId:string|null}) {
  return [...executives,"GESTOR","GESTOR_PATRIMONIAL","RH"].includes(actor.role) ||
    actor.role==="VISTORIADOR" && actor.id===row.inspectorId;
}
export function propertyInspectionKind(type:InspectionType) {
  return ({OCUPACAO:"entrada",DESOCUPACAO:"saida",REVISTORIA:"revistoria",FOTOGRAFICA:"fotografica",CONHECIMENTO:"conhecimento"} as const)[type];
}
