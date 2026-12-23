import { z } from "zod";

export const eventLabels={
  entrada:"Vistoria de entrada", divergencia:"Divergência", manutencao:"Manutenção",
  saida:"Vistoria de saída", revistoria:"Revistoria", fotografica:"Vistoria fotográfica", conhecimento:"Conhecimento do imóvel", preparo:"Preparação para nova locação", solucao:"Solução registrada",
};
export const propertyEvent=z.object({
  id:z.uuid(),propertyId:z.uuid(),kind:z.enum(Object.keys(eventLabels) as (keyof typeof eventLabels)[]),
  occurredOn:z.iso.date(),room:z.string().trim().max(80),
  description:z.string().trim().min(5).max(1200),
  protocol:z.string().trim().max(100).toUpperCase(),
  resolvesId:z.union([z.uuid(),z.literal("")]),
}).refine(e=>(e.kind==="solucao")===!!e.resolvesId);
export type EventInput=z.infer<typeof propertyEvent>;

export function checkEvent(input:EventInput,today:string){
  if(input.occurredOn>today) return "A data do registro não pode estar no futuro.";
  if(/@|(?:\d[ .()\-]*){10,}/.test(input.description+" "+input.room))
    return "Retire e-mails, telefones e documentos do histórico físico.";
}
