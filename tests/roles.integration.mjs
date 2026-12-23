// Executar somente no PostgreSQL local de teste. A transação é revertida.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname, "127.0.0.1");
assert.equal(process.env.WHATSAPP_DEMO, "1");
const require = createRequire(import.meta.url);
const { createDatabaseClient } = require("../src/lib/db.ts");
const { applyUserChange, parseUserChange } = require("../src/lib/user-management.ts");
const { roleScope } = require("../src/lib/roles.ts");
const { activeManagers } = require("../src/lib/assignments.ts");
const { ticketScope } = require("../src/lib/ticket-policy.ts");
const db = createDatabaseClient();
const rollback = Error("reverter teste de cargos");
const admin = {id:randomUUID(),role:"ADMIN"};
const targetId = randomUUID();
const providerId = randomUUID();
function form(fields, roles) {
  const data = new FormData();
  for (const [key,value] of Object.entries(fields)) data.set(key,String(value));
  for (const role of roles) data.append("roles",role);
  return data;
}
try {
  await db.$transaction(async tx => {
    await tx.user.createMany({data:[
      {id:admin.id,name:"Admin de teste",role:"GESTOR",roles:["GESTOR","ADMIN"],passwordHash:"disabled"},
      {id:targetId,name:"Gestor de teste",role:"GESTOR",roles:["GESTOR"],username:"teste-"+targetId.slice(0,12),passwordHash:"disabled"},
      {id:providerId,name:"Prestador de teste",role:"ATENDENTE",roles:["ATENDENTE","PRESTADOR","GESTOR_PATRIMONIAL"],passwordHash:"disabled"},
    ]});
    const edit=await parseUserChange(form({intent:"edit",id:targetId,version:0,role:"GESTOR",username:"teste-"+targetId.slice(0,12),name:"Gestor de teste"},["GESTOR","VISTORIADOR"]));
    await assert.rejects(applyUserChange(tx,{id:targetId,role:"GESTOR"},edit),/acesso/i);
    await applyUserChange(tx,admin,edit);
    const target=await tx.user.findUniqueOrThrow({where:{id:targetId}});
    assert.deepEqual(target.roles,["GESTOR","VISTORIADOR"]);
    assert.equal(target.sessionVersion,1);
    await assert.rejects(applyUserChange(tx,admin,edit),/mudou/);
    const self=await parseUserChange(form({intent:"edit",id:admin.id,version:0,role:"GESTOR",username:"admin-teste",name:"Admin de teste"},["GESTOR"]));
    await assert.rejects(applyUserChange(tx,admin,self),/própria conta/);
    await tx.user.update({where:{id:targetId},data:{role:"ATENDENTE"}});
    const legacy=await tx.user.findUniqueOrThrow({where:{id:targetId}});
    assert.deepEqual(legacy.roles,["VISTORIADOR","ATENDENTE"]);
    const providers=await tx.user.findMany({where:{AND:[roleScope(["PRESTADOR"]),{id:providerId}]}});
    assert.equal(providers.length,1);
    assert.ok((await activeManagers(tx,[providerId])).some(x=>x.id===providerId));
    assert.equal(await tx.ticket.count({where:ticketScope({id:targetId,role:"VISTORIADOR"})}),0);
    throw rollback;
  },{timeout:15000});
} catch(error) {
  if(error!==rollback) throw error;
  console.log("OK múltiplos cargos, administração, invalidação, seleção e isolamento");
} finally { await db.$disconnect(); }
