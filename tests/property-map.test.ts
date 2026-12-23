import test from "node:test";
import assert from "node:assert/strict";
import {mapLocation} from "../src/lib/property-map";

const property = { street: "Rua A & B", number: "42", neighborhood: "Centro", city: "Parobé", address: "Rua A & B, 42, Apto 4, Centro, Parobé" };
test("mapa usa endereço estruturado, sem enviar o complemento", () => {
  const map = mapLocation(property)!;
  assert.equal(map.address, "Rua A & B, 42, Centro, Parobé, RS, Brasil");
  assert.equal(new URL(map.embed).searchParams.get("q"), map.address);
  assert.equal(new URL(map.link).searchParams.get("query"), map.address);
});
test("endereço antigo precisa de cidade e pode usar uma seleção temporária", () => {
  const old = {...property, street:null, city:null, address:"Rua das Flores, 120"};
  assert.equal(mapLocation(old), null);
  assert.equal(mapLocation(old, "Taquara")?.address,"Rua das Flores, 120, Taquara, RS, Brasil");
  assert.equal(mapLocation({...old, address:""}, "Taquara"), null);
});
