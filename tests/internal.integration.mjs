import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname,"127.0.0.1");
const require=createRequire(import.meta.url);
const db=require("../src/lib/db.ts").getDatabase();
const {requireIntakeManager}=require("../src/lib/internal-orders.ts");
const {warrantyMatches}=require("../src/lib/warranty.ts");
const rollback=new Error("rollback");
try {
  await db.$transaction(async tx=>{
    const managerId=randomUUID(),providerId=randomUUID(),id=randomUUID();
    await tx.user.createMany({data:[{id:managerId,role:"GESTOR_PATRIMONIAL",name:"Gestão",passwordHash:"disabled"},
      {id:providerId,role:"PRESTADOR",name:"Teste",passwordHash:"disabled"}]});
    const base={sourcePropertyId:randomUUID(),description:"Revisão da instalação elétrica",category:"ELETRICA",urgency:"MEDIA",slaDeadline:new Date()};
    await tx.ticket.create({data:{...base,id,protocol:id,assignment:{create:{managerId}},internalOrder:{create:{participants:[]}}}});
    await requireIntakeManager(tx,id,managerId);
    await assert.rejects(requireIntakeManager(tx,id,randomUUID()),/triagem/);
    const previous=randomUUID();
    await tx.ticket.create({data:{...base,id:previous,protocol:previous,status:"FINALIZADO",finalizedAt:new Date(Date.now()-86400000),
      quotes:{create:{providerId,warrantyDays:10,laborCost:100,materialCost:0,totalCost:100,estimatedDays:1,description:base.description,status:"APROVADO"}}}});
    const matches=async ()=>(await warrantyMatches([id],tx)).get(id)??[];
    const rows=await matches();
    assert.deepEqual(rows.map(r=>r.previousId),[previous]);
    await tx.noticeFlag.create({data:{scope:"team",key:rows[0].key,actorId:managerId,done:true}});
    assert.equal((await matches())[0].reviewed,true);
    await tx.ticket.update({where:{id},data:{category:"OUTROS"}});
    assert.deepEqual(await matches(),[]);
    await tx.ticket.update({where:{id},data:{category:base.category,sourcePropertyId:randomUUID()}});
    assert.deepEqual(await matches(),[]);
    throw rollback;
  });
} catch(error) {
  if (error!==rollback) throw error;
  console.log("OK triagem exclusiva, garantia por imóvel e categoria, conferência e reversão");
} finally { await db.$disconnect(); }
