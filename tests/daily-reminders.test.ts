import {test} from "node:test";
import assert from "node:assert/strict";
import {reminders,type Preview} from "../src/lib/daily-reminders";
const urgent:Preview={id:"ordem",kind:"emergency",key:"alerta",title:"Emergência",protocol:"OS1",read:true};
const item:Preview={...urgent,kind:"whatsapp",key:"aviso",read:false};
const day={normal:true,emergency:true};
test("resumo diário e emergência mesmo lida, sem repetição nas consultas seguintes",()=>{
  const first=reminders([urgent,item],"dia1",day,{});
  assert.deepEqual(first.updates.map(n=>n.key),["digest","alerta"]);
  assert.equal(reminders([urgent,item],"dia1",day,first.saved).updates.length,0);
  assert.deepEqual(reminders([urgent,item],"dia2",day,first.saved).updates.map(n=>n.key),["digest","alerta"]);
  assert.equal(reminders([],"dia2",day,first.saved).updates.length,0);
});
test("plantão recebe só emergência e o resumo aguarda a abertura do expediente",()=>{
  const duty=reminders([urgent,item],"dia1",{normal:false,emergency:true},{});
  assert.deepEqual(duty.updates.map(n=>n.key),["alerta"]);
  const office=reminders([urgent,item],"dia1",day,duty.saved);
  assert.equal(office.updates.filter(n=>n.kind==="digest").length,1);
  assert.ok(!office.updates.some(n=>n.kind==="emergency"));
  const quiet=reminders([urgent,item],"dia1",{normal:false,emergency:false},{});
  assert.equal(quiet.updates.length,0);
});
