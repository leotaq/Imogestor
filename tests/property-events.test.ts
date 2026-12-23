import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {checkEvent,propertyEvent} from "../src/lib/property-events";

const row=propertyEvent.parse({id:randomUUID(),propertyId:randomUUID(),kind:"entrada",occurredOn:"2026-12-20",room:"Cozinha",description:"Tomadas testadas",protocol:" os-01 ",resolvesId:""});
test("histórico valida datas, tipo, protocolo e referência da solução",()=>{
  assert.equal(row.protocol,"OS-01");
  assert.ok(checkEvent(row,"2026-12-19"));
  assert.equal(checkEvent(row,"2026-12-20"),undefined);
  for(const change of [{kind:"solucao"},{kind:"contrato"},{occurredOn:"2026-02-31"},{resolvesId:randomUUID()}])
    assert.ok(!propertyEvent.safeParse({...row,...change}).success);
});
test("histórico evita e-mails e números de contato ou documento",()=>{
  for(const description of ["teste@example.com","(51) 99999-9999","123.456.789-00"])
    assert.ok(checkEvent({...row,description},row.occurredOn));
});
