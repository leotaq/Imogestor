// Somente PostgreSQL local. O cenário inteiro é revertido ao final.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname,"127.0.0.1");
const require=createRequire(import.meta.url);
const db=require("../src/lib/db.ts").createDatabaseClient();
const manager={id:randomUUID(),role:"GESTOR_PATRIMONIAL",name:"Gestor"};
const provider={id:randomUUID(),role:"PRESTADOR",name:"Prestador"};
let actor=manager;
function stub(path,exports) {
  const file=require.resolve(path);
  require.cache[file]={id:file,filename:file,loaded:true,exports};
}
stub("next/cache",{revalidatePath(){}});
stub("../src/lib/access.ts",{async requireUser(){return actor;}});
const {transitionTicket,markTicketPayment}=require("../src/app/ordens/actions.ts");
const {warrantyAction,reviewWarranty}=require("../src/app/ordens/garantia.ts");
const {warrantyMatches}=require("../src/lib/warranty.ts");
const {communication}=require("../src/lib/communication.ts");
const {saoPauloDateInput}=require("../src/lib/tickets.ts");
const rollback=new Error("rollback");
async function scenario(tx){
  globalThis.prisma=new Proxy(tx,{get(target,key){return key==="$transaction" ? fn=>fn(tx) : target[key];}});
  await tx.user.createMany({data:[manager,provider].map(a=>({...a,passwordHash:"disabled",active:true}))});
  const id=randomUUID(),previous=randomUUID();
  const base={category:"ELETRICA",description:"Reparo em garantia da tomada da cozinha",sourcePropertyId:randomUUID(),urgency:"MEDIA",slaDeadline:new Date(Date.now()+86400000)};
  await tx.ticket.create({data:{...base,protocol:previous,status:"FINALIZADO",finalizedAt:new Date(Date.now()-86400000),
    quotes:{create:{providerId:provider.id,status:"APROVADO",warrantyDays:90,laborCost:100,materialCost:10,totalCost:110,estimatedDays:1,description:base.description}}}});
  await tx.ticket.create({data:{...base,id,protocol:id,requesterId:manager.id,assignment:{create:{managerId:manager.id}},internalOrder:{create:{participants:[]}}}});
  const read=()=>tx.ticket.findUniqueOrThrow({where:{id}});
  async function run(fn,data,error=false) {
    const form=new FormData();
    for(const [k,v] of Object.entries({id,version:(await read()).updatedAt.toISOString(),...data}))form.set(k,v);
    const result=await fn({},form);
    assert.equal(!!result.error,error,fn.name+" "+JSON.stringify(result));
  }
  const [{key}]=(await warrantyMatches([id],tx)).get(id);
  const activate={key,intent:"activate",confirmed:"on"};
  await run(warrantyAction,activate,true);
  await run(reviewWarranty,{key,intent:"review"});
  actor={...manager,id:randomUUID()};
  await run(warrantyAction,activate,true);
  actor=manager;
  await run(warrantyAction,activate);
  await run(warrantyAction,activate,true);
  assert.equal((await read()).assignedProviderId,provider.id);
  assert.equal((await read()).status,"APROVADO_AGENDAMENTO");
  assert.equal(await tx.quote.count({where:{ticketId:id}}),0);
  const {tasks}=await communication(manager,id);
  assert.equal(tasks.length,1);
  assert.equal(tasks[0].recipient.name,provider.name);
  assert.ok(tasks[0].preset.includes(previous));
  const start={from:"APROVADO_AGENDAMENTO",to:"EM_EXECUCAO"};
  await run(transitionTicket,start,true);
  await run(warrantyAction,{intent:"schedule",date:saoPauloDateInput(new Date())});
  await run(transitionTicket,start);
  actor=provider;
  const finish={from:"EM_EXECUCAO",to:"CONCLUIDO_VALIDACAO"};
  await run(transitionTicket,finish,true);
  await tx.ticketMedia.createMany({data:["EXECUCAO_ANTES","EXECUCAO_DEPOIS"].map(stage=>({stage,url:randomUUID(),ticketId:id,fileType:"IMAGE",uploadedById:provider.id}))});
  await run(transitionTicket,finish);
  await run(markTicketPayment,{paid:"true"},true);
  actor=manager;
  await run(warrantyAction,{intent:"finish",validated:"on"});
  const result=await read();
  assert.equal(result.status,"FINALIZADO");
  assert.ok(result.finalizedAt);
  assert.equal(result.paymentPaidAt,null);
  throw rollback;
}
try {
  await assert.rejects(db.$transaction(scenario,{timeout:20000}),e=>e===rollback);
  console.log("OK acionamento, permissão, prestador original, mensagem, agenda, fotos e validação sem cobrança");
} finally {await db.$disconnect();}
