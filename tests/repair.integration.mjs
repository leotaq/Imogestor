// Somente banco local migrado. O cenário é revertido ao terminar.
import sharp from "sharp";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname,"127.0.0.1");
const require=createRequire(import.meta.url);
const { createDatabaseClient }=require("../src/lib/db.ts");
const db=createDatabaseClient();
const actor={id:randomUUID(),role:"GESTOR_PATRIMONIAL",name:"Gestão de teste"};
const id=randomUUID();
function stub(path,exports) {
  const file=require.resolve(path);
  require.cache[file]={id:file,filename:file,loaded:true,exports};
}
const photos=new Map();
stub("../src/lib/storage.ts",{...require("../src/lib/storage.ts"),mediaStorage:{
  async put(key,bytes){photos.set(key,bytes)},async remove(key){photos.delete(key)}
}});
process.env.PUBLIC_APP_URL="https://example.invalid";
stub("next/cache",{revalidatePath(){}});
stub("../src/lib/access.ts",{async requireUser(){return actor;}});
stub("next/navigation",{redirect(){throw new Error("redirect");}});
const {tokenHash}=require("../src/lib/approval.ts");
const { manageRepair, proposeRepair }=require("../src/app/ordens/reparo.ts");
const { checkRepair }=require("../src/lib/owner-repair.ts");
const rollback=new Error("Fim do cenário de teste");
try {
  await assert.rejects(db.$transaction(async tx=>{
    globalThis.prisma=new Proxy(tx,{get(target,key){
      return key==="$transaction" ? fn=>fn(tx) : target[key];
    }});
    await tx.user.create({data:{...actor,passwordHash:"disabled"}});
    const deadline=new Date(Date.now()-86400000);
    await tx.ticket.create({data:{
      id,protocol:id,description:"Teste",category:"OUTROS",urgency:"MEDIA",
      status:"EM_EXECUCAO",responsibility:"PROPRIETARIO",slaDeadline:deadline,scheduledEndAt:deadline,
      assignment:{create:{managerId:actor.id}},
      ownerRepair:{create:{deadline,phase:"active",owner:"Teste",phone:"+12025550113"}},
    }});
    const read=()=>tx.ownerRepair.findUniqueOrThrow({where:{ticketId:id}});
    async function run(intent,revision,note=""){
      const form=new FormData();
      for (const [k,v] of Object.entries({id,intent,revision,note})) form.set(k,v);
      return manageRepair({},form);
    }
    const token="T".repeat(43);
    await tx.ownerRepair.update({where:{ticketId:id},data:{linkHash:tokenHash(token),
      expires:new Date(Date.now()+86400000),requirements:["Fotos"]}});
    const original=await read();
    const form=new FormData();
    form.set("phase","active");
    form.set("token",token);
    form.set("note","Reparo realizado");
    assert.match((await proposeRepair({},form)).error,/Anexe/);
    form.append("files",new File(["inválida"],"foto.jpg",{type:"image/jpeg"}));
    assert.match((await proposeRepair({},form)).error,/fotos válidas/);
    assert.equal((await read()).revision,original.revision);
    assert.match((await run("finish",original.revision,"Verificado")).error,/Aguarde as fotos/);
    await tx.ownerRepair.update({where:{ticketId:id},data:{requirements:[]}});
    form.delete("files");
    await assert.rejects(proposeRepair({},form),/redirect/);
    assert.equal((await read()).phase,"reported");
    const reported=await read();
    await assert.rejects(checkRepair(tx,id),/Resolva o reparo/);
    assert.ok((await run("revise",reported.revision,"Chuva")).success);
    const revised=await read();
    assert.deepEqual(revised.deadline,deadline);
    assert.ok((await run("release",original.revision,"Desistência")).error);
    assert.ok((await run("release",revised.revision)).error);
    assert.ok((await run("release",revised.revision,"Desistência")).success);
    await checkRepair(tx,id);
    const ticket=await tx.ticket.findUniqueOrThrow({where:{id},include:{logs:true,assignment:true}});
    assert.equal(ticket.status,"EM_COTACAO");
    assert.equal(ticket.assignment.managerId,actor.id);
    assert.equal(ticket.paymentPaidAt,null);
    assert.equal(ticket.scheduledEndAt,null);
    assert.equal(ticket.logs.length,3);
    assert.equal((await read()).phase,"released");
    const invitation=await run("link",(await read()).revision);
    assert.ok(invitation.link,invitation.error);
    const proposal=new FormData();
    for(const [k,v] of Object.entries({phase:"invited",token:invitation.link.split("/").pop(),owner:"Proprietário fictício",
      phone:"+12025550172",date:new Date(Date.now()+3*86400000).toISOString().slice(0,10),executor:"Técnica de confiança",access:"Portaria"})) proposal.set(k,v);
    await assert.rejects(proposeRepair({},proposal),/redirect/);
    assert.match((await proposeRepair({},proposal)).error,/indisponível/);
    const proposed=await read();
    assert.equal(proposed.phase,"review");
    assert.equal(proposed.deadline,null);
    assert.equal(proposed.executor,"Técnica de confiança");
    assert.equal((await tx.ticket.findUniqueOrThrow({where:{id}})).status,"EM_COTACAO");
    const requirements=["Fotos","Documentos","Confirmação do inquilino","Vistoria presencial"];
    const decision=new FormData();
    decision.set("id",id);
    decision.set("revision",proposed.revision);
    decision.set("intent","accept");
    for(const check of requirements)decision.append("checks",check);
    assert.ok((await manageRepair({},decision)).success);
    const accepted=await read();
    assert.equal(accepted.phase,"active");
    assert.deepEqual(accepted.requirements,requirements);
    const completion=await run("link",accepted.revision);
    form.set("token",completion.link.split("/").pop());
    const image=await sharp({create:{width:96,height:96,channels:3,background:"green"}}).jpeg().toBuffer();
    form.append("files",new File([image],"teste.jpg",{type:"image/jpeg"}));
    await assert.rejects(proposeRepair({},form),/redirect/);
    const report=await read();
    assert.equal(report.photoIds.length,1);
    assert.equal(photos.size,1);
    decision.set("revision",report.revision);
    decision.set("intent","finish");
    decision.set("note","Teste de vistoria e documentos");
    for(const check of requirements.slice(0,3))decision.append("verified",check);
    assert.match((await manageRepair({},decision)).error,/comprovação/);
    decision.append("verified",requirements[3]);
    assert.ok((await manageRepair({},decision)).success);
    const finished=await tx.ticket.findUniqueOrThrow({where:{id},include:{assignment:true,quotes:true}});
    assert.equal(finished.assignment.managerId,actor.id);
    assert.equal(finished.status,"FINALIZADO");
    assert.equal(finished.paymentPaidAt,null);
    assert.equal(finished.quotes.length,0);
    assert.equal((await read()).phase,"done");
    throw rollback;
  }),error=>{if(error!==rollback)throw error;return true});
  assert.equal(await db.ticket.count({where:{id}}),0);
  console.log("OK renegociação, prazo anterior, retomada com motivo e reversão do teste");
} finally {
  delete globalThis.prisma;
  await db.$disconnect();
}
