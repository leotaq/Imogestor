export const proofs = ["Fotos", "Documentos", "Confirmação do inquilino", "Vistoria presencial"] as const;
export const phases: Record<string,string> = {
  invited:"Aguardando o proprietário", review:"Proposta para análise", revise:"Aguardando novo prazo",
  active:"Em execução pelo proprietário", reported:"Conclusão para conferir",
  done:"Conclusão validada", released:"Condução pela imobiliária",
};
export function paused(phase?: string) {
  return ["review","revise","active","reported","done"].includes(phase ?? "");
}
export function eligible(t: {status:string; responsibility?:string|null; scheduledAt?:Date|null; scheduledStartAt?:Date|null; scheduledEndAt?:Date|null}) {
  return t.responsibility==="PROPRIETARIO" && ["EM_COTACAO","AGUARDANDO_APROVACAO"].includes(t.status)
    && !t.scheduledAt && !t.scheduledStartAt && !t.scheduledEndAt;
}
