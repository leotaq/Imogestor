import test from "node:test";
import assert from "node:assert/strict";
import {actions as a,average,duration,metrics,periodStart} from "../src/lib/performance";

const now=Date.parse("2026-12-21T12:00Z");
const event=(action:string,minutes:number)=>({action,createdAt:new Date(now-minutes*60000)});
const run=(logs:ReturnType<typeof event>[],status="EM_COTACAO")=>metrics({
  id:"a",protocol:"OS1",manager:"b",status,logs},now-60*60000,now);
test("primeiro envio após triagem mesmo quando há nova triagem, adiamento e dispensa",()=>{
  const r=run([event(a.sent,100),event(a.triage,90),event(a.triage,70),event(a.dismissed,54),
    event("WhatsApp · adiado por 24 horas",49),event(a.sent,45),event(a.sent,30)]);
  assert.equal(r.response,45*60000);
  assert.equal(r.sent,2);
  assert.equal(r.dismissed,1);
});
test("sem dupla contagem de primeiro contato em período posterior",()=>{
  const r=run([event(a.triage,150),event(a.sent,90),event(a.sent,20)]);
  assert.equal(r.response,null);
  assert.equal(r.sent,1);
  assert.equal(run([event(a.sent,5)]).response,null);
});
test("aprovação conta rodadas e preserva o início ao renovar",()=>{
  const r=run([event(a.approval,110),event(a.approval,85),event(a.refused,50),
    event(a.approval,40),event(a.accepted,30),event(a.approval,15)],"AGUARDANDO_APROVACAO");
  assert.equal(r.waiting,15*60000);
  assert.equal(average(r.decisions),35*60000);
  assert.equal(run([event(a.approval,80),event(a.owner,50)],"AGUARDANDO_APROVACAO").waiting,null);
});
test("uma reincidência por ordem e remoção preserva garantia",()=>{
  assert.equal(run([event(a.repeat,12),event(a.undo,5)]).repeat,false);
  assert.equal(run([event(a.repeat,12),event(a.claim,8),event(a.undo,5)]).repeat,true);
  assert.equal(run([event(a.repeat,120)]).repeat,false);
});
test("período usa meia-noite de Brasília e diferencia zero de ausência",()=>{
  assert.equal(periodStart(now,7),Date.parse("2026-12-15T03:00Z"));
  assert.equal(periodStart(Date.parse("2026-12-21T01:20Z"),1),Date.parse("2026-12-20T03:00Z"));
  assert.equal(duration(average([])),"Sem dados");
  assert.equal(duration(0),"< 1 min");
  assert.equal(duration(3660000),"1 h 1 min");
});
test("durações exatas sem unidades vazias",()=>{
  assert.equal(duration(3600000),"1 h");
  assert.equal(duration(86400000),"1 d");
});
