import test from "node:test";
import assert from "node:assert/strict";
import { warrantyEnd, warrantyKey } from "../src/lib/warranty";

test("garantia vigente desde a finalização até o instante anterior ao vencimento",()=>{
  const start=new Date("2026-12-01T16:00Z"), end=new Date("2026-12-31T16:00Z");
  assert.deepEqual(warrantyEnd(start,30,start.getTime()),end);
  assert.deepEqual(warrantyEnd(start,30,end.getTime()-1),end);
  assert.equal(warrantyEnd(start,30,end.getTime()),null);
  assert.equal(warrantyEnd(start,0,start.getTime()),null);
  assert.equal(warrantyEnd(null,30,start.getTime()),null);
  assert.equal(warrantyEnd(start,30,start.getTime()-1),null);
});
test("a conferência é individual por ordem, orçamento e vigência",()=>{
  const ends=new Date();
  const key=warrantyKey("A","1",ends);
  assert.notEqual(key,warrantyKey("B","1",ends));
  assert.notEqual(key,warrantyKey("A","2",ends));
  assert.notEqual(key,warrantyKey("A","1",new Date(ends.getTime()+100)));
});
