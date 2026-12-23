import type { Notice } from "./notice-rules";

export type Preview = Pick<Notice,"id"|"key"|"kind"|"protocol"|"title"|"read">;
type Saved = {day?:string; keys?:string[]};
type Allowed = {normal:boolean;emergency:boolean};
export function reminders(notices:Preview[],today:string,allowed:Allowed,saved:Saved){
  const current=saved.day===today;
  const seen=new Set(current && Array.isArray(saved.keys)?saved.keys:[]);
  const updates:{key:string;kind:Notice["kind"]|"digest";title:string}[]=[];
  if(notices.length && allowed.normal && !seen.has("digest")){
    const count=notices.filter(n=>n.kind==="whatsapp").length;
    updates.push({key:"digest",kind:"digest",title:"Resumo do dia · "+(notices.length-count)+" alertas internos e "+count+" pendências de WhatsApp"});
    seen.add("digest");
  }
  for(const n of notices){
    const emergency=n.kind==="emergency";
    if(seen.has(n.key) || !(emergency?allowed.emergency:allowed.normal)) continue;
    if(emergency || (current && !n.read)) updates.push({key:n.key,kind:n.kind,title:n.protocol+" · "+n.title});
    seen.add(n.key);
  }
  return {updates,saved:{day:today,keys:[...seen]}};
}
