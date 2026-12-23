import test from "node:test";
import assert from "node:assert/strict";
import { reviewOptions } from "../src/lib/review-rules";

test("prestador só responde ao retorno solicitado",()=>{
  assert.deepEqual(reviewOptions("open",false,false,true,true),[]);
  assert.deepEqual(reviewOptions("return",false,false,true,true),["reported"]);
  assert.deepEqual(reviewOptions("reported",false,false,true,true),[]);
});
test("uma contestação ativa por ordem e nova análise após encerramento",()=>{
  assert.deepEqual(reviewOptions(undefined,true,false,false,true),["open"]);
  assert.deepEqual(reviewOptions("open",true,false,false,true),[]);
  assert.deepEqual(reviewOptions("resolved",true,false,false,true),["open"]);
  assert.deepEqual(reviewOptions("declined",true,false,false,true),["open"]);
});
test("sem prestador o gestor pode decidir sem solicitar retorno",()=>{
  assert.deepEqual(reviewOptions("open",true,true,false,false),["resolved","declined"]);
  assert.deepEqual(reviewOptions("reported",true,true,false,true),["return","resolved","declined"]);
});
