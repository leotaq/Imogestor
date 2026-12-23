import { createRequire } from "node:module";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname,"127.0.0.1");
const require=createRequire(import.meta.url);
const db=require("../src/lib/db.ts").createDatabaseClient();
const actor={id:randomUUID(),role:"GESTOR_PATRIMONIAL",name:"Gestor"};
function stub(path,exports){
  const file=require.resolve(path);
  require.cache[file]={id:file,filename:file,loaded:true,exports};
}
stub("next/cache",{revalidatePath(){}});
stub("../src/lib/access.ts",{async requireUser(roles){assert.ok(roles.includes(actor.role));return actor;}});
const {registerEvent}=require("../src/app/imoveis/historico.ts");
const rollback=new Error("rollback");
async function scenario(tx){
  globalThis.prisma=new Proxy(tx,{get(target,key){return key==="$transaction"?fn=>fn(tx):target[key];}});
  await tx.user.create({data:{...actor,passwordHash:"disabled"}});
  const [{id:propertyId}]=await tx.$queryRaw`SELECT id FROM public.properties LIMIT 1`;
  const id=randomUUID(),protocol=randomUUID().toUpperCase(),issue=randomUUID();
  const base={id:issue,propertyId,kind:"divergencia",occurredOn:"2026-01-01",description:"Tomada avariada",room:"Cozinha",protocol,resolvesId:""};
  async function run(changes={},expected){
    const f=new FormData();
    for(const [k,v] of Object.entries({...base,...changes}))f.set(k,v);
    const r=await registerEvent({},f);
    if(expected) assert.match(r.error,expected);
    else assert.ok(r.success,r.error);
  }
  await tx.ticket.create({data:{id,protocol,sourcePropertyId:randomUUID(),category:"ELETRICA",urgency:"MEDIA",description:"Teste de histórico",slaDeadline:new Date()}});
  await run({},/deste imóvel/);
  await tx.ticket.update({where:{id},data:{sourcePropertyId:propertyId}});
  await run();
  const solution={kind:"solucao",id:randomUUID(),resolvesId:issue,protocol:""};
  await run({...solution,occurredOn:"2025-12-31"},/data/);
  await run(solution,/Finalize/);
  const another=randomUUID().toUpperCase();
  await tx.ticket.create({data:{protocol:another,sourcePropertyId:propertyId,category:"ELETRICA",urgency:"MEDIA",description:"Outra manutenção",slaDeadline:new Date(),status:"FINALIZADO",finalizedAt:new Date()}});
  await run({...solution,protocol:another},/ordem vinculada/);
  for (const kind of ["entrada","manutencao","saida","preparo"]) {
    const eventId=randomUUID();
    await run({kind,id:eventId,protocol:kind==="manutencao"?protocol:""});
    const event=await tx.propertyEvent.findUniqueOrThrow({where:{id:eventId}});
    assert.equal(event.kind,kind);
    assert.equal(event.propertyId,propertyId);
    assert.equal(event.ticketId,kind==="manutencao"?id:null);
  }
  await tx.ticket.update({where:{id},data:{status:"FINALIZADO",finalizedAt:new Date()}});
  await run(solution);
  const saved=await tx.propertyEvent.findUniqueOrThrow({where:{resolvesId:issue}});
  assert.equal(saved.authorId,actor.id);
  assert.equal(saved.ticketId,id);
  throw rollback;
}
try{
  await assert.rejects(db.$transaction(scenario),e=>e===rollback);
  console.log("OK vínculo exclusivo, datas, pendência, autoria, solução e reversão");
} finally {await db.$disconnect();}
