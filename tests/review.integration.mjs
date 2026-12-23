import {createRequire} from "node:module";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname,"127.0.0.1");
const require=createRequire(import.meta.url);
const db=require("../src/lib/db.ts").createDatabaseClient();
const [tenant,manager,other,provider,outsider,admin]=["SOLICITANTE","GESTOR_PATRIMONIAL","GESTOR_PATRIMONIAL","PRESTADOR","SOLICITANTE","ADMIN"].map(role=>({id:randomUUID(),name:role,role}));
let actor;
function stub(path,exports){
  const file=require.resolve(path);
  require.cache[file]={id:file,filename:file,loaded:true,exports};
}
stub("next/cache",{revalidatePath(){}});
stub("../src/lib/access.ts",{async requireUser(roles){assert.ok(roles.includes(actor.role));return actor;}});
const {technicalReview}=require("../src/app/ordens/revisao.ts");
const {noticeFeed}=require("../src/lib/notices.ts");
const {communication}=require("../src/lib/communication.ts");
globalThis.React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
const {ReviewPanel}=require("../src/components/review-panel.tsx");
const rollback=new Error("rollback");
async function run(tx){
  globalThis.prisma=new Proxy(tx,{get(target,key){return key==="$transaction"?fn=>fn(tx):target[key];}});
  await tx.user.createMany({data:[tenant,manager,other,provider,outsider,admin].map(a=>({...a,passwordHash:"disabled"}))});
  const id=randomUUID(),date=new Date(Date.now()-45*86400000);
  await tx.ticket.create({data:{id,protocol:id,requesterId:tenant.id,description:"Teste de revisão",category:"PINTURA",urgency:"MEDIA",slaDeadline:date,assignedProviderId:provider.id,assignment:{create:{managerId:manager.id}}}});
  async function panel(who){
    const staff=[manager,other,admin].includes(who);
    return renderToStaticMarkup(await ReviewPanel({id,staff,manage:who===manager||who===admin,
      provider:who===provider,hasProvider:true,notify:staff}));
  }
  const current=()=>tx.technicalReview.findUnique({where:{ticketId:id}});
  async function change(who,phase,fail=false,revision){
    actor=who;
    const f=new FormData();
    f.set("id",id);f.set("revision",revision??(await current())?.revision??"");f.set("phase",phase);f.set("note","Descrição técnica para teste interno: "+phase);
    const result=await technicalReview({},f);
    assert.equal(!!result.error,fail,phase+" "+JSON.stringify(result));
  }
  await change(tenant,"open",true);
  await tx.ticket.update({where:{id},data:{status:"FINALIZADO",finalizedAt:date,paymentPaidAt:date}});
  const quote=await tx.quote.create({data:{ticketId:id,providerId:provider.id,status:"APROVADO",laborCost:90,materialCost:30,totalCost:120,description:"Teste de orçamento",estimatedDays:1,warrantyDays:30}});
  await change(outsider,"open",true);
  await change(provider,"open",true);
  assert.match(await panel(tenant),/Contestar conclusão/);
  await change(tenant,"open");
  assert.match(await panel(manager),/Analisar contestação/);
  assert.doesNotMatch(await panel(other),/Analisar contestação/);
  assert.equal(await panel(provider),"");
  await change(tenant,"open",true);
  await change(other,"return",true);
  await change(manager,"return",true,"");
  await change(manager,"return");
  const providerView=await panel(provider);
  assert.match(providerView,/Informar retorno realizado/);
  assert.match(providerView,/teste interno: return/);
  assert.doesNotMatch(providerView,/teste interno: open/);
  assert.doesNotMatch(await panel(tenant),/teste interno: return/);
  const data=await communication(manager,id);
  assert.ok((await panel(manager)).includes(encodeURIComponent(data.tasks[0].key)));
  assert.equal(data.tasks[0].recipient.name,provider.name);
  assert.ok(!data.tasks[0].preset.includes("teste interno"));
  await change(provider,"resolved",true);
  await change(provider,"reported");
  assert.equal((await noticeFeed(manager,id)).notices[0].title,"Validar retorno do prestador");
  assert.match(await panel(manager),/teste interno: reported/);
  assert.doesNotMatch(await panel(provider),/Informar retorno realizado/);
  await change(manager,"resolved");
  assert.match(await panel(tenant),/teste interno: resolved/);
  assert.equal(await panel(provider),"");
  assert.equal((await noticeFeed(manager,id)).notices.length,0);
  await change(tenant,"open");
  await change(admin,"declined");
  assert.match(await panel(tenant),/Contestação não procedente/);
  const t=await tx.ticket.findUniqueOrThrow({where:{id},include:{logs:true}});
  assert.equal(t.logs.length,6);
  assert.ok(t.logs.every(l=>l.isInternal));
  assert.equal(t.status,"FINALIZADO");
  assert.deepEqual(t.paymentPaidAt,date);
  assert.deepEqual(t.finalizedAt,date);
  const quotes=await tx.quote.findMany({where:{ticketId:id}});
  assert.deepEqual(quotes,[quote]);
  const {markTicketPayment}=require("../src/app/ordens/actions.ts");
  async function payment(who, paid, denied=false) {
    actor=who;
    const form=new FormData();
    form.set("id",id);
    form.set("paid",String(paid));
    const result=await markTicketPayment({},form);
    assert.equal(!!result.error,denied,JSON.stringify(result));
  }
  for (const who of [tenant,provider,other]) await payment(who,false,true);
  assert.deepEqual((await tx.ticket.findUnique({where:{id}})).paymentPaidAt,date);
  await payment(manager,false);
  assert.equal((await tx.ticket.findUnique({where:{id}})).paymentPaidAt,null);
  await payment(manager,true,true);
  await payment(tenant,true);
  await payment(admin,false);
  await payment(admin,true,true);
  await payment(provider,true);
  assert.equal((await tx.ticket.findUnique({where:{id}})).status,"FINALIZADO");
  throw rollback;
}
try{
  await assert.rejects(db.$transaction(run,{timeout:20000}),e=>e===rollback);
  console.log("OK revisão, acesso, conflito, retorno, privacidade, decisão e pagamento");
}finally{await db.$disconnect();}
