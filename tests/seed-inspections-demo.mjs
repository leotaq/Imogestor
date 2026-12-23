// Contas fictícias para a demonstração local de cargos.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
assert.equal(new URL(process.env.NOVABASE_DATABASE_URL).hostname,"127.0.0.1");
assert.equal(process.env.WHATSAPP_DEMO,"1");
const require=createRequire(import.meta.url);
const {createDatabaseClient}=require("../src/lib/db.ts");
const {hashPassword}=require("../src/lib/password.ts");
const db=createDatabaseClient();
const users=[
  {id:"10000000-0000-4000-8000-000000000071",username:"gestora-vistoria-teste",name:"Clara Piloto",role:"GESTOR",roles:["GESTOR","VISTORIADOR"]},
  {id:"10000000-0000-4000-8000-000000000072",username:"vistoriador-teste",name:"Rafael Piloto",role:"VISTORIADOR",roles:["VISTORIADOR"]},
];
try {
  const passwordHash=await hashPassword("TesteLocal!2026");
  for(const user of users) {
    const existing=await db.user.findUnique({where:{id:user.id}});
    if(existing) {
      assert.equal(existing.username,user.username);
      continue;
    }
    await db.user.create({data:{...user,passwordHash}});
  }
  console.log("Contas fictícias disponíveis para testar cargos.");
} finally {await db.$disconnect();}
