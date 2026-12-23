import test from "node:test";
import assert from "node:assert/strict";
import { allowedNow, defaultOffice, defaultPersonal, noticesFor, priorityOf } from "../src/lib/notice-rules";

const now = new Date("2026-12-21T13:00:00Z");
const date = now.getTime();
const order: Parameters<typeof noticesFor>[0] = {
  id: "demo", protocol: "OS-1", createdAt: now, urgency: "EMERGENCIAL", status: "NOVO_CHAMADO",
  slaDeadline: new Date(date + 60000), scheduledEndAt: null, approvalExpiresAt: null, responsibility: null,
  paymentDocument: null, assignment: null, logs: [], quoteInvites: [], quotes: [],
};
const assigned = { managerId: "ana", unread: true, revision: "v1" };
const list = (change: Partial<typeof order>, user = "ana") => noticesFor({ ...order, ...change },user,"Ana",date);

test("assumir encerra a falta de responsável sem encerrar a emergência", () => {
  assert.deepEqual(list({}).map(n => n.kind), ["claim", "emergency"]);
  assert.deepEqual(list({assignment:assigned}).map(n => n.kind), ["transfer", "emergency"]);
  assert.deepEqual(list({assignment:assigned},"bruno").map(n => n.kind), ["emergency"]);
  assert.equal(list({status:"CANCELADO"}).length,0);
  assert.equal(list({status:"FINALIZADO"}).length,0);
});
test("o retorno de um prestador encerra apenas o convite correspondente", () => {
  const invitations = ["A","B"].map(name => ({providerId:name, provider:{name}, invitationId:name, createdAt:now}));
  const items = list({status:"EM_COTACAO",quoteInvites:invitations,quotes:[{providerId:"A"}]});
  assert.deepEqual(items.filter(n=>n.kind==="whatsapp").map(n=>n.title),["Enviar convite a B"]);
});
test("aprovação vencida pede renovação sem propor envio do link", () => {
  const items = list({status:"AGUARDANDO_APROVACAO",approvalExpiresAt:new Date(date-1)});
  assert.equal(items.some(n=>n.kind==="whatsapp"),false);
  assert.ok(items.some(n=>n.title.includes("Renovar")));
});
test("a prioridade manual não altera a urgência nem supera uma emergência", () => {
  const n = list({ urgency: "BAIXA" })[0];
  assert.equal(priorityOf(n,date),0);
  assert.equal(priorityOf({...n,due:null},date+86400000),1);
  assert.equal(priorityOf({...n,priority:true},date),2);
  assert.equal(priorityOf(n,date+61000),2);
  assert.equal(priorityOf(list({})[0],date),3);
  assert.equal(n.urgency,"BAIXA");
});
test("plantão recebe emergências fora do expediente e preferências restringem o turno", () => {
  const office = {...defaultOffice,duty:["ana"]};
  const night = new Date("2026-12-22T00:00:00Z");
  assert.deepEqual(allowedNow(night,"ana",office,defaultPersonal),{normal:false,emergency:true});
  assert.deepEqual(allowedNow(night,"bruno",office,defaultPersonal),{normal:false,emergency:false});
  assert.ok(allowedNow(now,"bruno",office,defaultPersonal).normal);
  assert.ok(!allowedNow(now,"bruno",office,{...defaultPersonal,custom:true,start:"11:00"}).normal);
});

test("proposta para análise pausa os convites e preserva o gestor",()=>{
  const repair={phase:"review",revision:"r1",updatedAt:now,deadline:null};
  const items=list({repair,status:"EM_COTACAO",assignment:assigned,quoteInvites:[
    {providerId:"p",provider:{name:"Paulo"},invitationId:"i",createdAt:now},
  ]});
  assert.equal(items.find(i=>i.kind==="approval")?.managerId,"ana");
  assert.ok(!items.some(i=>i.template==="invite"));
});

test("renegociar mantém a cobrança pelo prazo aceito até o relato da conclusão",()=>{
  const repair={phase:"revise",revision:"r2",updatedAt:now,deadline:new Date(date-1000)};
  const t={status:"EM_EXECUCAO" as const,repair};
  const items=list(t);
  assert.equal(items.filter(i=>i.kind==="deadline").length,1);
  assert.equal(items.filter(i=>i.template==="reminder").length,1);
  const reported=list({...t,repair:{...repair,phase:"reported"}});
  assert.ok(reported.some(i=>i.kind==="service"));
  assert.ok(!reported.some(i=>i.kind==="deadline" || i.kind==="whatsapp"));
});

test("alerta de garantia sai da central após a conferência ou o fim da cotação",()=>{
  const match={key:"demo:budget:garantia-q1",protocol:"OS-ANTIGA",ends:new Date(date+2000),reviewed:false};
  const warranties=[match];
  assert.ok(list({warranties}).some(n=>n.key===match.key));
  assert.ok(list({warranties,status:"EM_COTACAO"}).some(n=>n.key===match.key));
  assert.ok(!list({warranties,status:"AGUARDANDO_APROVACAO"}).some(n=>n.key===match.key));
  assert.ok(!list({warranties:[{...match,reviewed:true}]}).some(n=>n.key===match.key));
});

test("ordem interna encaminha ao gestor e cria avisos individuais só para contatos escolhidos",()=>{
  const people=[{id:"a",name:"Roberto",label:"Gestor de locações"},{id:"b",name:"Carla",label:"Outro"}];
  const data={assignment:assigned,participants:people,logs:[{id:"x",action:"Ordem interna aberta",createdAt:now}]};
  const items=list(data);
  assert.ok(items.some(n=>n.title==="Ordem interna para sua triagem"));
  assert.ok(!list(data,"bruno").some(n=>n.kind==="transfer"));
  const messages=items.filter(n=>n.kind==="whatsapp");
  assert.deepEqual(messages.map(n=>n.participantId),["a","b"]);
  assert.equal(new Set(messages.map(n=>n.key)).size,2);
  assert.equal(list({...data,participants:[people[0]]})[0].key,messages[0].key);
  assert.ok(!list({...data,participants:[],status:"CONCLUIDO_VALIDACAO"}).some(n=>n.kind==="whatsapp"));
  assert.notEqual(list({...data,status:"FINALIZADO"})[0].key,messages[0].key);
});

test("garantia solicita agendamento ao prestador original e validação sem cobrança",()=>{
  const data={claim:{protocol:"OS-100"},assignment:{...assigned,unread:false},urgency:"MEDIA" as const};
  const notices=list({...data,status:"APROVADO_AGENDAMENTO"});
  assert.deepEqual(notices.map(n=>n.kind),["service","whatsapp"]);
  assert.equal(notices[1].claimProtocol,"OS-100");
  assert.equal(notices[1].template,"custom");
  const done=list({...data,status:"CONCLUIDO_VALIDACAO",participants:[]});
  assert.deepEqual(done.map(n=>n.title),["Validar reparo em garantia"]);
  assert.deepEqual(list({...data,status:"FINALIZADO"}),[]);
});

test("revisão tem alerta e contato próprio mesmo em ordem finalizada",()=>{
  const row={status:"FINALIZADO" as const,review:{phase:"return",revision:"r1",updatedAt:now}};
  const active=list(row);
  assert.equal(active[0].title,"Acompanhar retorno técnico");
  assert.ok(active[1].reviewReturn);
  assert.equal(active[1].key,"demo:whatsapp:r1:review");
  assert.deepEqual(list({...row,review:{...row.review,phase:"reported"}}).map(n=>n.title),["Validar retorno do prestador"]);
  assert.deepEqual(list({...row,status:"CANCELADO"}),[]);
});

test("chaves só geram aviso na janela vigente e não incluem antigo morador", () => {
  const participants = [
    {id:"k",name:"Clara",label:"Responsável pelas chaves"},
    {id:"p",name:"Rita",label:"Proprietário"},
  ];
  const visit = {participants,status:"APROVADO_AGENDAMENTO" as const,
    scheduledStartAt:new Date(date+60000),scheduledEndAt:new Date(date+120000)};
  const access = (changes:Partial<typeof order>) => list({...visit,...changes}).filter(n=>n.template==="access");
  const [notice] = access({});
  assert.deepEqual(access({}).map(n=>n.participantId),["k"]);
  assert.deepEqual(list(visit).filter(n=>n.participantId).map(n=>n.participantId),["k","p"]);
  assert.notEqual(access({scheduledStartAt:new Date(date+90000)})[0].key,notice.key);
  for(const changes of [{scheduledStartAt:null},{scheduledEndAt:null},{scheduledEndAt:now},
    {participants:participants.slice(1)},{status:"CANCELADO" as const},{status:"EM_EXECUCAO" as const}])
    assert.equal(access(changes).length,0);
  assert.equal(list({participants}).some(n=>n.participantId==="k"),false);
});

test("dia inteiro inclui o último dia e não mantém avisos de visita vencida",()=>{
  const day=new Date("2026-12-21T03:00:00Z");
  const row={...order,status:"APROVADO_AGENDAMENTO" as const,scheduledStartAt:day,scheduledEndAt:day,
    participants:[{id:"a",name:"Clara",label:"Responsável pelas chaves"}]};
  const active=list(row);
  assert.ok(!active.some(n=>n.kind==="deadline"));
  assert.deepEqual(active.filter(n=>n.kind==="whatsapp").map(n=>n.template),["access","visit"]);
  const expired=noticesFor(row,"ana","Ana",day.getTime()+86400000);
  assert.ok(expired.some(n=>n.kind==="deadline"));
  assert.ok(!expired.some(n=>n.kind==="whatsapp"));
});

test("documento continua pendente após pagamento, sem repetir a cobrança de pagamento",()=>{
  const paid={status:"FINALIZADO" as const,paymentDocument:"RECIBO",finalizedAt:new Date(date-40*86400000)};
  const event=(action:string)=>({action,id:action,createdAt:now});
  const payment=event("Pagamento confirmado");
  const notices=list({...paid,logs:[payment]});
  assert.deepEqual(notices.map(n=>n.kind),["fiscal","whatsapp"]);
  assert.equal(notices[1].template,"document");
  assert.equal(list({...paid,logs:[event("Documento financeiro enviado"),payment]}).length,1);
  assert.equal(list({...paid,logs:[event("Documento financeiro recebido"),payment]}).length,0);
  assert.notEqual(list({...paid,logs:[event("Documento financeiro pendente"),payment]})[1].key,notices[1].key);
});
