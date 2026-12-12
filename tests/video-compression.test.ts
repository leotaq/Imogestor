import test from "node:test";
import assert from "node:assert/strict";
import { compressVideo, videoProfile } from "../src/lib/video-compression";

const budget = 4 * 1024 * 1024;

test("preserva Full HD quando cabe e limita vídeos maiores sem inverter a orientação", () => {
  const hd = videoProfile(1920, 1080, 5, budget, true);
  assert.deepEqual([hd.w, hd.h], [1920, 1080]);
  const vertical = videoProfile(2160, 3840, 10, budget, true);
  assert.deepEqual([vertical.w, vertical.h], [720, 1280]);
  const small = videoProfile(480, 360, 7, budget, false);
  assert.deepEqual([small.w, small.h], [480, 360]);
});

test("orçamento muito pequeno não derruba a qualidade abaixo do piso", () => {
  const normal = videoProfile(1280, 720, 5, budget, true);
  const limited = videoProfile(1280, 720, 60, budget, true);
  assert.ok(limited.bitrate >= normal.bitrate * 0.67);
});

test("mantém o original para arquivos pequenos", async () => {
  const file = new File(["qa"], "teste.mp4");
  assert.equal(await compressVideo(file, budget, () => assert.fail(), new AbortController().signal), file);
});
