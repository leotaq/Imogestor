import test from "node:test";
import assert from "node:assert/strict";
import { photoRows, reportHistory } from "../src/lib/laudo-history";

test("fotos de conclusão ficam lado a lado e preservam pares de antes e depois",()=>{
  const a={stage:"Antes" as const}, b={stage:"Depois" as const};
  assert.deepEqual(photoRows([b,b]).map(row=>row.map(i=>i.number)),[[1,2]]);
  assert.deepEqual(photoRows([a,b,b,b]).map(row=>row.map(i=>i.photo.stage)),[["Antes","Depois"],["Depois","Depois"]]);
  assert.deepEqual(photoRows([a,a,a]).map(row=>row.length),[2,1]);
  assert.deepEqual(photoRows([]),[]);
});

test("histórico por perfil preserva o relato e a validação sem expor links nem notas internas",()=>{
  const base={details:"texto",createdAt:new Date(),user:null,isInternal:true};
  const logs=[
    {...base,action:"Reparo do proprietário validado",user:{name:"Bruno"}},
    {...base,action:"Conclusão informada pelo proprietário"},
    {...base,action:"Atualização registrada"},
    {...base,action:"Link do proprietário gerado",details:"link pessoal"},
    {...base,action:"Triagem atualizada",isInternal:false},
  ];
  const internal=reportHistory(logs,true);
  assert.deepEqual(internal.map(e=>e.action),[logs[4].action,logs[3].action,logs[1].action,logs[0].action]);
  assert.equal(internal[1].details,"");
  assert.equal(internal[3].author,"Bruno");
  assert.deepEqual(reportHistory(logs,false).map(e=>e.action),["Triagem atualizada"]);
});
