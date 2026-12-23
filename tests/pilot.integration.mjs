// Apenas dados de demonstração. Todo o piloto roda em uma transação revertida.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname,"127.0.0.1");
assert.equal(process.env.WHATSAPP_DEMO,"1");
const require=createRequire(import.meta.url);
const db=require("../src/lib/db.ts").createDatabaseClient();
let actor;
function mock(path,exports){
  const id=require.resolve(path);
  require.cache[id]={id,filename:id,loaded:true,exports};
}
mock("next/cache",{revalidatePath(){}});
mock("../src/lib/access.ts",{async requireUser(roles){
  if(!roles.includes(actor.role)) throw Error("Perfil bloqueado");
  return actor;
}});
const {restoreOrder}=require("../src/lib/order-management.ts");
const {messageAction,resumeMessages}=require("../src/app/ordens/whatsapp.ts");
const {communication}=require("../src/lib/communication.ts");
const {noticeFeed}=require("../src/lib/notices.ts");
const {serviceHours}=require("../src/lib/sla.ts");
const {saveDefaults,adjustDeadline,reschedule}=require("../src/app/ordens/prazos.ts");
const {assignOrder}=require("../src/lib/assignments.ts");
const {renderText}=require("../src/lib/messages.ts");
const form=values=>{const f=new FormData();for(const [k,v] of Object.entries(values))f.set(k,String(v));return f};
const rollback=Error("reverter piloto");
async function pilot(tx){
  globalThis.prisma=new Proxy(tx,{get:(t,k)=>k==="$transaction"?fn=>fn(tx):t[k]});
  const roles=["ADMIN","GESTOR_PATRIMONIAL","GESTOR_PATRIMONIAL","PRESTADOR","PRESTADOR","GESTOR","ATENDENTE","SOLICITANTE","PROPRIETARIO"];
  const users=roles.map((role,i)=>({id:randomUUID(),role,name:"Piloto "+i,passwordHash:"disabled"}));
  const [admin,manager,other,a,b]=users;
  a.phone="+12025550180";b.phone="+12025550181";
  await tx.user.createMany({data:users});
  const [property]=await tx.$queryRaw`SELECT id FROM public.properties LIMIT 1`;
  const now=Date.now(),phone="+12025550182";
  const log=action=>({create:{action,details:"Piloto",userId:manager.id}});
  const invite={create:[a,b].map(p=>({providerId:p.id}))};
  const participants=["Proprietário","Responsável pelas chaves"].map((label,i)=>({label,name:"Contato "+i,id:randomUUID(),phone}));
  const cases=[
    {logs:log("Chamado aberto pelo formulário público")},
    ...["INQUILINO","PROPRIETARIO","CONDOMINIO"].map(responsibility=>({responsibility,status:"EM_COTACAO",logs:log("Triagem atualizada")})),
    {status:"EM_COTACAO",quoteInvites:invite},
    {status:"APROVADO_AGENDAMENTO",assignment:{create:{managerId:manager.id}},assignedProviderId:a.id,scheduledStartAt:new Date(now+3600000),scheduledEndAt:new Date(now+7200000),internalOrder:{create:{participants}}},
    {status:"CANCELADO",quoteInvites:invite},
    {deletedAt:new Date(),logs:log("Chamado aberto")},
    {status:"CONCLUIDO_VALIDACAO",assignedProviderId:b.id},
    {status:"FINALIZADO",finalizedAt:new Date(),paymentPaidAt:new Date(),assignedProviderId:a.id,logs:log("Pagamento confirmado")},
  ];
  const orders=[];
  for(const data of cases){
    const id=randomUUID();
    orders.push(await tx.ticket.create({data:{id,protocol:id,category:"PINTURA",description:"Teste de manutenção da pintura",urgency:"MEDIA",
      sourcePropertyId:property.id,requesterName:"Cliente piloto",requesterContact:phone,requesterType:"PROPRIETARIO",slaDeadline:new Date(now+60000),...data}}));
  }
  const feed=async (i,user=manager)=>(await noticeFeed(user,orders[i].id)).notices;
  const messages=async i=>(await feed(i)).filter(n=>n.kind==="whatsapp");
  for(let i=0;i<10;i++){
    const keys=(await messages(i)).map(n=>n.key);
    assert.equal(keys.length,new Set(keys).size);
    assert.deepEqual((await feed(i,admin)).filter(n=>n.kind==="whatsapp").map(n=>n.key),keys);
  }
  for(actor of users.slice(3)){
    assert.equal(await noticeFeed(actor,orders[0].id),null);
    await assert.rejects(messageAction({}),/Perfil bloqueado/);
  }
  actor=manager;
  const original=orders[0];
  const opening=await communication(manager,original.id);
  assert.equal(opening.tasks[0].recipient.phone,phone);
  assert.equal(original.requesterId,null);
  const claim=(await feed(0)).find(n=>n.kind==="claim");
  await tx.noticeFlag.create({data:{key:claim.key,scope:"user:"+manager.id,actorId:manager.id,read:true}});
  assert.ok((await feed(0)).some(n=>n.key===claim.key && n.read));
  await assignOrder(tx,manager,{intent:"claim",id:original.id});
  for(const u of [manager,other,admin]) assert.ok(!(await feed(0,u)).some(n=>n.kind==="claim"));
  const {getTicket}=require("../src/lib/ticket-queries.ts");
  const assignment=await tx.ticketAssignment.findUniqueOrThrow({where:{ticketId:original.id}});
  const transfer={id:original.id,intent:"transfer",managerId:other.id,revision:assignment.revision,reason:"Troca de plantão"};
  const {assignmentInput}=require("../src/lib/assignments.ts");
  assert.ok(!assignmentInput.safeParse({...transfer,reason:"  "}).success);
  await assignOrder(tx,manager,transfer);
  assert.ok((await feed(0,other)).some(n=>n.kind==="transfer"));
  assert.ok(!(await feed(0,manager)).some(n=>n.kind==="transfer"));
  for(const staff of [manager,other]){
    const visible=await getTicket(staff,original.id);
    assert.ok(visible.logs.some(l=>l.details.includes("Troca de plantão")));
  }
  const next=await tx.ticketAssignment.findUniqueOrThrow({where:{ticketId:original.id}});
  assert.equal(next.managerId,other.id);
  await assignOrder(tx,other,{...transfer,managerId:manager.id,revision:next.revision});
  const defaults={BAIXA:120,MEDIA:60,ALTA:20,EMERGENCIAL:4};
  await assert.rejects(saveDefaults({},form(defaults)),/Perfil bloqueado/);
  actor=admin;
  assert.ok((await saveDefaults({},form({...defaults,ALTA:80}))).error);
  assert.ok((await saveDefaults({},form(defaults))).success);
  assert.deepEqual(await serviceHours(tx),defaults);
  const read=()=>tx.ticket.findUniqueOrThrow({where:{id:original.id}});
  assert.deepEqual((await read()).slaDeadline,original.slaDeadline);
  const adjustment=form({id:original.id,version:(await read()).updatedAt.toISOString(),reason:"Disponibilidade do morador",hours:48});
  actor=other;
  assert.ok((await adjustDeadline({},adjustment)).error);
  actor=manager;
  assert.ok((await adjustDeadline({},adjustment)).success);
  assert.equal((await read()).slaDeadline.getTime()-original.createdAt.getTime(),48*3600000);
  assert.ok((await adjustDeadline({},adjustment)).error);
  for(let i=1;i<=3;i++){
    const data=await communication(manager,orders[i].id);
    assert.deepEqual(data.tasks.map(t=>t.template),["triage"]);
    const text=renderText(data.models.triage,{...data.fields,nome:data.tasks[0].recipient.name});
    assert.ok(text.includes(orders[i].protocol));
    assert.match(text,[null,/inquilino/,/orçamentos/,/condomínio/][i]);
  }
  const triage=await communication(manager,orders[1].id);
  const fields={id:orders[1].id,version:triage.version,key:triage.tasks[0].key,model:"triage",recipient:"Cliente piloto",phone,text:"Teste",link:""};
  assert.match((await messageAction({...fields,op:"later"})).error,/motivo/);
  assert.match((await messageAction({...fields,op:"prepare",revision:"obsoleto"})).error,/modelo mudou/);
  assert.ok((await messageAction({...fields,op:"later",reason:"Aguardando retorno"})).success);
  assert.equal((await messages(1)).length,0);
  assert.ok((await communication(manager,orders[1].id)).tasks[0].until>now);
  const dismiss={...fields,op:"dismiss",reason:"Aviso já realizado"};
  assert.ok((await messageAction(dismiss)).error);
  actor=admin;
  assert.ok((await messageAction(dismiss)).success);
  assert.equal((await communication(manager,orders[1].id)).tasks.length,0);
  const audit=await tx.ticketLog.findMany({where:{ticketId:orders[1].id,action:{startsWith:"WhatsApp"}}});
  assert.equal(audit.length,2);
  assert.ok(audit.every(l=>l.details.includes(triage.revisions.triage) && !l.details.includes(phone)));
  actor=manager;
  const data=await communication(manager,orders[4].id);
  assert.equal(data.tasks.length,2);
  for(const t of data.tasks){
    const fields={id:orders[4].id,version:data.version,op:"prepare",model:"invite",key:t.key,recipient:t.recipient.name,phone:t.recipient.phone,text:"Convite piloto",link:""};
    assert.ok((await messageAction({...fields,phone:fields.phone===a.phone?b.phone:a.phone})).error);
    const ready=await messageAction(fields);
    assert.ok(ready.demo,ready.error);
    assert.ok(ready.text.includes(t.invite));
    assert.ok(!ready.text.includes(data.tasks.find(x=>x!==t).invite));
    assert.equal((await messages(4)).length,2);
    assert.ok((await messageAction({...fields,op:"release",attempt:ready.attempt})).success);
  }
  await tx.quote.create({data:{ticketId:orders[4].id,providerId:a.id,laborCost:10,materialCost:0,totalCost:10,estimatedDays:1,warrantyDays:0,description:"Orçamento piloto"}});
  assert.deepEqual((await communication(manager,orders[4].id)).tasks.map(t=>t.recipient.phone),[b.phone]);
  assert.equal((await messages(5)).filter(n=>n.template==="access").length,1);
  const {revokeInvitation,inviteProvider}=require("../src/app/ordens/cotacoes.ts");
  const revoke=person=>revokeInvitation({},form({id:orders[4].id,provider:person.id,reason:"Indisponibilidade",invitation:data.tasks.find(t=>t.recipient.phone===person.phone).invite}));
  actor=admin;
  assert.match((await revoke(a)).error,/respondeu/);
  actor=other;
  assert.ok((await revoke(b)).error);
  actor=admin;
  assert.ok((await revoke(b)).success);
  assert.equal((await messages(4)).length,0);
  assert.equal(await getTicket(b,orders[4].id),null);
  assert.ok(await getTicket(a,orders[4].id));
  assert.ok((await inviteProvider({},form({id:orders[4].id,provider:b.id}))).success);
  assert.ok((await revoke(b)).error);
  const fresh=(await communication(admin,orders[4].id)).tasks[0];
  assert.ok(!data.tasks.some(t=>t.invite===fresh.invite));
  actor=manager;
  const oldKeys=(await messages(5)).map(n=>n.key);
  const day=new Date(now+86400000*4).toISOString().slice(0,10);
  const visit={id:orders[5].id,version:orders[5].updatedAt.toISOString(),start:day,end:day,from:"09:00",to:"11:00",reason:"Reagendamento combinado com o morador"};
  actor=other;
  assert.ok((await reschedule({},form(visit))).error);
  actor=manager;
  assert.ok((await reschedule({},form({...visit,to:"08:00"}))).error);
  assert.ok((await reschedule({},form(visit))).success);
  assert.ok((await reschedule({},form(visit))).error);
  const changed=await messages(5);
  assert.equal(changed.length,oldKeys.length);
  assert.ok(changed.every(n=>!oldKeys.includes(n.key)));
  assert.equal((await messages(6)).length,0);
  assert.equal((await messages(7)).length,0);
  assert.deepEqual((await messages(8)).map(n=>n.template),["completion"]);
  const deleted=orders[7];
  await restoreOrder(tx,admin,{id:deleted.id,version:deleted.updatedAt.toISOString()});
  const restored=await communication(manager,deleted.id);
  assert.ok(restored.hold);
  assert.ok((await feed(7)).some(n=>n.restored));
  assert.equal((await messages(7)).length,0);
  const manual={key:"manual",op:"prepare",text:"Teste",phone,recipient:"Cliente",link:"",model:"custom"};
  for(const i of [6,7]){
    assert.match((await messageAction({...manual,id:orders[i].id,version:orders[i].updatedAt.toISOString()})).error,/suspensa/);
  }
  const resume={id:deleted.id,version:restored.version};
  assert.ok((await resumeMessages({},form(resume))).error);
  assert.ok((await resumeMessages({},form({...resume,checked:"on"}))).success);
  assert.deepEqual((await messages(7)).map(n=>n.template),["opening"]);
  assert.deepEqual((await messages(9)).map(n=>n.template),["payment"]);
  throw rollback;
}
try{
  await assert.rejects(db.$transaction(pilot,{timeout:30000}),error=>{if(error!==rollback)throw error;return true});
  console.log("OK piloto de dez ordens, permissões, prazos, triagem, convites e fila");
}finally{await db.$disconnect()}
