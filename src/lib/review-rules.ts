export const reviewLabels={
  open:"Contestação recebida",
  return:"Retorno solicitado ao prestador",
  reported:"Retorno informado pelo prestador",
  resolved:"Revisão resolvida",
  declined:"Contestação não procedente",
};
export type ReviewPhase=keyof typeof reviewLabels;
export function activeReview(phase?:string){
  return phase==="open" || phase==="return" || phase==="reported";
}
export function reviewOptions(phase:string|undefined,request:boolean,manage:boolean,provider:boolean,hasProvider:boolean):ReviewPhase[]{
  if(!activeReview(phase)) return request?["open"]:[];
  if(provider && phase==="return") return ["reported"];
  if(!manage) return [];
  return hasProvider && phase!=="return" ? ["return","resolved","declined"] : ["resolved","declined"];
}
