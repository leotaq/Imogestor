import test from "node:test";
import assert from "node:assert/strict";
import { trackingIdentity, trackingKey } from "../src/lib/public-tracking";

test("a consulta aceita DDD, código de país e CPF com ou sem máscara", () => {
  const plain = trackingIdentity.parse({ phone: "51999991234", cpf: "52998224725" });
  const masked = trackingIdentity.parse({ phone: "+55 (51) 99999-1234", cpf: "529.982.247-25" });
  assert.deepEqual(plain, masked);
  assert.equal(trackingIdentity.safeParse({ ...plain, phone: "99999-1234" }).success, false);
  assert.equal(trackingIdentity.safeParse({ ...plain, cpf: "00000000000" }).success, false);
  assert.equal(trackingIdentity.safeParse({ ...plain, cpf: "52998224726" }).success, false);
});

test("o verificador depende do telefone e CPF completos", () => {
  const secret = process.env.AUTH_SECRET;
  try {
    process.env.AUTH_SECRET = crypto.randomUUID();
    const identity = trackingIdentity.parse({ phone: "51999991234", cpf: "52998224725" });
    const key = trackingKey(identity);
    assert.match(key, /^[0-9a-f]{64}$/);
    assert.notEqual(key, trackingKey({ ...identity, cpf: "11144477735" }));
    assert.notEqual(key, trackingKey(trackingIdentity.parse({ ...identity, phone: "51999991235" })));
  } finally {
    if (secret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = secret;
  }
});
