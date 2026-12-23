import assert from "node:assert/strict";
import test from "node:test";
import { canCopyDraft, desktopLink, renderText, templates, validTemplate } from "../src/lib/messages";

test("WhatsApp Desktop mantém acentos, linhas e parâmetros do link na mensagem", () => {
  const text = "Olá, João!\nOrçamento #1 & 2 + visita?\nhttps://example.org/?x=1&y=2";
  const url = new URL(desktopLink("(51) 99999-1234", text)!);
  assert.equal(url.protocol, "whatsapp:");
  assert.equal(url.hostname, "send");
  assert.deepEqual([...url.searchParams], [["phone","5551999991234"],["text",text]]);
  assert.equal(desktopLink("99999-1234", text), null);
  assert.equal(desktopLink("", text), null);
});

test("modelos recusam variáveis desconhecidas, links individuais e texto vazio", () => {
  assert.ok(Object.values(templates).every(validTemplate));
  for (const value of [" ", "{telefone}", "Olá {nome", "/convites/privado", "/aprovar/privado", "a".repeat(1801)])
    assert.equal(validTemplate(value), false);
});

test("valores dos contatos são substituídos uma vez, sem reinterpretar variáveis", () => {
  const fields = { nome:"Ana {categoria}", categoria:"Pintura", protocolo:"OS-1", periodo:"", encaminhamento:"", documento:"", imovel:"" };
  assert.equal(renderText("{nome} · {protocolo} · {nome}",fields), "Ana {categoria} · OS-1 · Ana {categoria}");
});

test("cópia de rascunho dispensa telefone e preserva a revisão de links individuais", () => {
  assert.ok(canCopyDraft("visit", "Visita amanhã"));
  assert.ok(!canCopyDraft("custom", "  "));
  assert.ok(!canCopyDraft("invite", "Convite"));
  assert.ok(!canCopyDraft("approval", "Aprovar"));
  for (const path of ["reparo","aprovar","convites"])
    assert.ok(!canCopyDraft("custom", "https://example.org/"+path+"/teste"));
});
