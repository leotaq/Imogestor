import { parseSaoPauloDate,saoPauloDateInput } from "./tickets";

export const actions={
  triage:"Triagem atualizada",sent:"WhatsApp · envio confirmado manualmente",dismissed:"WhatsApp · dispensado",
  approval:"Link de aprovação emitido",accepted:"Orçamento aprovado pelo link",refused:"Orçamento recusado pelo link",
  owner:"Reparo confirmado pelo gestor",cancel:"Chamado cancelado",claim:"Garantia acionada",
  repeat:"Reincidência confirmada",undo:"Vínculo de reincidência removido",
};
export type EventLog={action:string;createdAt:Date;details?:string};
export type MetricOrder={id:string;protocol:string;status:string;manager:string;logs:EventLog[]};
export function periodStart(now:number,days:number) {
  return parseSaoPauloDate(saoPauloDateInput(new Date(now)))!.getTime()-(days-1)*86400000;
}
export function duration(ms:number|null) {
  if(ms===null) return "Sem dados";
  if(ms<60000) return "< 1 min";
  const minutes=Math.floor(ms/60000),hours=Math.floor(minutes/60);
  if(hours>=24) return Math.floor(hours/24)+" d"+(hours%24?" "+hours%24+" h":"");
  return hours ? hours+" h"+(minutes%60?" "+minutes%60+" min":"") : minutes+" min";
}
export function average(values:number[]) {
  return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
}
export function metrics(t:MetricOrder,start:number,now:number){
  let triage:number|null=null,first:number|null=null,approval:number|null=null;
  let sent=0,dismissed=0,repeat=false,claim=false,previous="";
  const decisions:number[]=[];
  for(const log of t.logs){
    const at=log.createdAt.getTime(),kind=log.action;
    if(at>now) continue;
    if(kind===actions.triage) triage??=at;
    if(kind===actions.sent){
      if(at>=start) sent++;
      if(triage!==null) first??=at;
    }
    if(kind===actions.dismissed && at>=start) dismissed++;
    if(kind===actions.approval) approval??=at;
    if(kind===actions.accepted || kind===actions.refused){
      if(approval!==null && at>=start) decisions.push(at-approval);
      approval=null;
    }
    if(kind===actions.owner || kind===actions.cancel) approval=null;
    if(kind===actions.repeat || kind===actions.undo){
      repeat=kind===actions.repeat && at>=start;
      previous=repeat ? log.details??"" : "";
    }
    if(kind===actions.claim && at>=start) claim=true;
  }
  return {sent,dismissed,decisions,repeat:repeat||claim,previous,claim,
    response:first!==null && first>=start && triage!==null ? first-triage:null,
    waiting:t.status==="AGUARDANDO_APROVACAO" && approval!==null ? now-approval:null};
}
