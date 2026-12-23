import assert from "node:assert/strict";
import test from "node:test";
import { sharedContacts, participantsSchema } from "../src/lib/participants";

test("a lista pode começar vazia e impede duplicidade mesmo com outra formatação",()=>{
  const person={name:"Roberto",label:"Gestor de locações",phone:"+1 202 555 0117"};
  assert.deepEqual(participantsSchema.parse([]),[]);
  assert.equal(participantsSchema.parse([person])[0].phone,"+12025550117");
  assert.ok(!participantsSchema.safeParse([person,{...person,phone:"+12025550117"}]).success);
  assert.ok(!participantsSchema.safeParse([{...person,phone:"123"}]).success);
});

test("telefone compartilhado distingue nomes e normaliza números",()=>{
  const a={name:"Maria Silva",phone:"(51) 99999-0001",label:"Proprietário"};
  const b={name:"Pedro",phone:"+5551999990001",label:"Inquilino"};
  assert.ok(!participantsSchema.safeParse([a,{...b,name:" MARIA  silva "}]).success);
  const people=participantsSchema.parse([a,b]);
  assert.deepEqual(sharedContacts(people,a.phone),people);
  assert.deepEqual(sharedContacts(people,""),[]);
  assert.deepEqual(sharedContacts([a],b.phone),[]);
});
