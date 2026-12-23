import { whatsappPhoneSchema } from "./credentials";

export const templateNames = {
  opening: "Confirmação de abertura", triage: "Aviso ao proprietário", invite: "Convite para orçamento",
  approval: "Solicitação de aprovação", visit: "Agendamento do prestador", access: "Visita ao imóvel",
  completion: "Confirmação de conclusão", ownerCompletion: "Conclusão ao proprietário",
  document: "Solicitar nota ou recibo",
  payment: "Pagamento ao prestador", reminder: "Cobrança de retorno", custom: "Mensagem personalizada",
};
export type Template = keyof typeof templateNames;
export const templates: Record<Template,string> = {
  opening: "Olá, {nome}! Recebemos sua solicitação de {categoria}. O protocolo é {protocolo}. Avisaremos sobre os próximos passos.",
  triage: "Olá, {nome}! Concluímos a análise inicial da ordem {protocolo}, referente a {categoria} no imóvel {imovel}. {encaminhamento}",
  invite: "Olá, {nome}! Gostaríamos de solicitar um orçamento de {categoria} para a ordem {protocolo}. Confira os detalhes e envie sua proposta pelo seu link individual.",
  approval: "Olá, {nome}! As propostas de {categoria} da ordem {protocolo} estão disponíveis para sua análise. Use o link pessoal abaixo para decidir.",
  visit: "Olá, {nome}! O orçamento da ordem {protocolo} foi aprovado. Pode confirmar a visita para {periodo}?",
  access: "Olá, {nome}! Agendamos o atendimento da ordem {protocolo} para {periodo}. Alguém poderá receber o prestador?",
  completion: "Olá, {nome}! O prestador informou que concluiu o serviço da ordem {protocolo}. O problema foi resolvido?",
  ownerCompletion: "Olá, {nome}! A manutenção de {categoria} no imóvel {imovel}, ordem {protocolo}, foi concluída pelo prestador.",
  document: "Olá, {nome}! Para completar a documentação da ordem {protocolo}, pedimos o envio do seguinte documento pelo Imogestor: {documento}. Obrigado!",
  payment: "Olá, {nome}! O pagamento referente à ordem {protocolo} foi registrado. Obrigado pelo atendimento.",
  reminder: "Olá, {nome}! Poderia nos dar um retorno sobre a ordem {protocolo}?",
  custom: "Olá, {nome}! Entramos em contato sobre a ordem {protocolo}.",
};
export const variables = ["nome","protocolo","categoria","imovel","periodo","encaminhamento","documento"] as const;
export type Fields = Record<typeof variables[number],string>;
export function renderText(text: string, values: Fields) {
  return text.replace(/\{(\w+)\}/g, (part,k: keyof Fields) => Object.hasOwn(values,k) ? values[k] : part);
}
export function validTemplate(text: string) {
  return !!text.trim() && text.length <= 1800 && !/[{}]/.test(renderText(text, {
    nome:"", protocolo:"", categoria:"", imovel:"", periodo:"", encaminhamento:"", documento:"",
  })) && !/\/(aprovar|convites|reparo)\//i.test(text);
}
export function desktopLink(phone: string, text: string) {
  const value = whatsappPhoneSchema.safeParse(phone);
  if (!value.success) return null;
  return "whatsapp://send?phone=" + value.data.slice(1) + "&text=" + encodeURIComponent(text);
}
export type Recipient = { label: string; name: string; phone: string };
export type Task = {
  key: string; title: string; template: Template; recipient: Recipient;
  claim?: boolean; preset?: string; until?: number; busy?: boolean; preparation?: string; invite?: string;
};
export const templateScope = "whatsapp:templates";
export const taskScope = (key:string) => "whatsapp:task:" + key;

export function canCopyDraft(model: Template, text: string) {
  return model !== "invite" && model !== "approval" && !!text.trim()
    && !/\/(aprovar|convites|reparo)\//i.test(text);
}

export const reviewScope = (id:string) => "whatsapp:restore:"+id;

export const decisionReasons = {
  later:["Aguardando retorno","Contato em conferência","Horário combinado","WhatsApp indisponível"],
  dismiss:["Resolvido por outro canal","Aviso já realizado","Destinatário não se aplica","Aviso duplicado"],
};
