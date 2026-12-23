import test from "node:test";
import assert from "node:assert/strict";
import { propertyCodeLabel, propertySearchTerm } from "../src/lib/property-code";

test("COD preserva zeros, separadores e letras sem repetir o prefixo", () => {
  for (const code of ["123", "001-A", "CODIGO", "A/09"]) {
    assert.equal(propertyCodeLabel(code), "COD " + code);
    assert.equal(propertySearchTerm(propertyCodeLabel(code)), code);
  }
  assert.equal(propertyCodeLabel("cod 123"), "COD 123");
  assert.equal(propertyCodeLabel("Indisponível"), "Sem COD");
  assert.equal(propertyCodeLabel(undefined), "Sem COD");
  assert.equal(propertySearchTerm(" cod   001 "), "001");
  assert.equal(propertySearchTerm("Rua das Flores"), "Rua das Flores");
});
