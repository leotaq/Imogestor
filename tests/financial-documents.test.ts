import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { prepareDocument, prepareMedia } from "../src/lib/storage";
import { providerDocumentScope, documentLimit } from "../src/lib/finance";

test("documentos exigem prestador atribuído, orçamento aprovado e tipo fiscal", () => {
  const scope = providerDocumentScope("prestador");
  assert.equal(scope.assignedProviderId, "prestador");
  assert.deepEqual(scope.quotes, { some: { providerId: "prestador", status: "APROVADO" } });
  assert.deepEqual(scope.paymentDocument, { in: ["NOTA_FISCAL", "RECIBO"] });
  assert.deepEqual(scope.status, { in: ["APROVADO_AGENDAMENTO", "EM_EXECUCAO", "CONCLUIDO_VALIDACAO", "FINALIZADO"] });
});

test("arquivo falso, truncado ou acima do limite é recusado", async () => {
  for (const file of [new File(["texto"], "nota.pdf", { type: "application/pdf" }),
    new File(["%PDF-1.7 arquivo incompleto"], "nota.pdf"), new File([new ArrayBuffer(documentLimit + 1)], "grande.pdf")]) {
    assert.equal(await prepareDocument(file), null);
  }
});

test("foto é reduzida e pode ser lida após a conversão", async () => {
  const png = await sharp({ create: { width: 3200, height: 2400, channels: 3, background: "white" } }).png().toBuffer();
  const file = new File([new Uint8Array(png)], "recibo.png");
  const fiscal = await prepareDocument(file);
  const common = await prepareMedia(file);
  assert.ok(fiscal && common);
  assert.ok(fiscal.bytes.length < png.length && common.bytes.length < png.length);
  assert.equal((await sharp(fiscal.bytes).metadata()).width, 3000);
  assert.equal((await sharp(common.bytes).metadata()).width, 2048);
});
