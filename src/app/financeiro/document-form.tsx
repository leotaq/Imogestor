"use client";

import { startTransition, useActionState, useState } from "react";
import { documentLimit } from "@/lib/finance";
import { recordDocument, uploadDocument } from "./actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function DocumentForm({ id, version, done }: { id: string; version: string; done: boolean }) {
  const [state, action, pending] = useActionState(recordDocument, {});
  return <form action={action} className="flex flex-wrap items-center gap-2">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="version" value={version} />
    {!done && <Input name="reference" required maxLength={100} aria-label="Número ou referência" placeholder="Número ou referência" className="w-48 max-w-full" />}
    <Button variant="outline" disabled={pending}>{pending ? "Salvando…" : done ? "Reabrir pendência" : "Registrar recebimento"}</Button>
    {state.error && <span className="text-xs text-destructive" role="alert">{state.error}</span>}
  </form>;
}

// Fotos grandes precisam caber na requisição antes da otimização no servidor.
async function shrinkPhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024) return null;
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 3000 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return jpeg && jpeg.size <= documentLimit ? new File([jpeg], "documento.jpg", { type: jpeg.type }) : null;
  } finally { image.close(); }
}

export function DocumentUpload({ id, version, replace }: { id: string; version: string; replace: boolean }) {
  const [state, action, pending] = useActionState(uploadDocument, {});
  const [error, setError] = useState("");
  const [preparing, setPreparing] = useState(false);
  return <form className="mt-4 space-y-3 border-t pt-4" onSubmit={async event => {
    event.preventDefault();
    if (preparing || pending) return;
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    if (!(file instanceof File) || !file.size) return setError("Selecione um arquivo.");
    setError("");
    if (file.size > documentLimit) {
      setPreparing(true);
      const photo = await shrinkPhoto(file).catch(() => null);
      setPreparing(false);
      if (!photo) return setError("O arquivo excede 4 MB. Escolha um PDF menor ou outra foto.");
      data.set("file", photo);
    }
    startTransition(() => action(data));
  }}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="version" value={version} />
    <label className="grid gap-2 text-sm font-medium">
      {replace ? "Enviar versão corrigida" : "Anexar documento"}
      <Input type="file" name="file" disabled={pending || preparing} required accept="application/pdf,image/jpeg,image/png,image/webp" onChange={() => setError("")} />
    </label>
    <p className="text-xs text-muted-foreground">PDF de até 4 MB ou foto JPEG, PNG ou WebP. Fotos maiores serão reduzidas quando possível. Confira a legibilidade.</p>
    {(error || state.error) && <p role="alert" className="text-sm text-destructive">{error || state.error}</p>}
    {state.success && <p role="status" className="text-sm text-primary">{state.success}</p>}
    <Button disabled={pending || preparing}>{preparing ? "Reduzindo foto…" : pending ? "Enviando…" : "Enviar para conferência"}</Button>
  </form>;
}
