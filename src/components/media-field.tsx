"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Paperclip } from "lucide-react";
import { Input } from "@/components/ui/input";
import { mediaAccept, uploadsSchema } from "@/lib/ticket-validation";

const mb = 1024 * 1024;
// Reserva margem para o formulário multipart no envio à Vercel.
const requestBudget = 4 * mb;
const size = (bytes: number) => (bytes / mb).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " MB";
const video = (file: File) => /^video\/(mp4|webm)$/i.test(file.type) || /\.(mp4|webm)$/i.test(file.name);
const total = (files: File[]) => files.reduce((n, file) => n + file.size, 0);

export function MediaField({ onBlocked, disabled = false }: { onBlocked: (blocked: boolean) => void; disabled?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const originals = useRef<File[]>([]);
  const task = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [keep, setKeep] = useState(false);
  const [hasVideo, setHasVideo] = useState(false);

  useEffect(() => {
    const form = input.current?.form;
    function reset() {
      task.current?.abort();
      originals.current = [];
      setMessage("");
      setError("");
      setHasVideo(false);
      setProcessing(false);
      setKeep(false);
      onBlocked(false);
    }
    form?.addEventListener("reset", reset);
    return () => {
      task.current?.abort();
      form?.removeEventListener("reset", reset);
    };
  }, [onBlocked]);

  async function prepare(files: File[], keepOriginal: boolean) {
    task.current?.abort();
    const controller = new AbortController();
    const signal = controller.signal;
    task.current = controller;
    originals.current = files;
    const videos = files.filter(video);
    setHasVideo(Boolean(videos.length));
    setKeep(keepOriginal);
    setProcessing(false);
    setMessage("");
    setError("");
    onBlocked(true);

    function reject(reason: string) {
      setError(reason);
      setProcessing(false);
      setMessage("");
    }
    if (!files.length) { onBlocked(false); return; }
    if (files.length > 5 || files.some(file => !file.size)) return reject("Selecione até cinco arquivos não vazios.");
    if (!videos.length) {
      if (!uploadsSchema.safeParse(files).success) return reject("Cada foto pode ter até 10 MB, com 25 MB no total.");
      onBlocked(false);
      return;
    }

    let remaining = requestBudget - total(files.filter(file => !video(file)));
    let left = videos.length;
    const ready: File[] = [];
    if (!keepOriginal && remaining > 0) {
      setProcessing(true);
      setMessage("Preparando vídeos…");
      try {
        const { compressVideo } = await import("@/lib/video-compression");
        for (const file of files) {
          if (signal.aborted) return;
          if (!video(file)) { ready.push(file); continue; }
          const current = videos.length - left + 1;
          const result = await compressVideo(file, remaining / left, percent => {
            if (!signal.aborted) setMessage(`Comprimindo vídeo ${current} de ${videos.length} · ${percent}%`);
          }, signal).catch(() => file);
          ready.push(result);
          remaining -= result.size;
          left--;
        }
      } catch {
        // Se o navegador não conseguir carregar o conversor, mantemos os arquivos.
        ready.splice(0, ready.length, ...files);
      }
    } else ready.push(...files);
    if (signal.aborted || !input.current) return;
    setProcessing(false);
    const before = total(files);
    const after = total(ready);
    if (after > requestBudget) {
      return reject(`O envio com vídeo ficou em ${size(after)}. O limite é 4 MB por envio. Recorte o vídeo ou envie menos arquivos por vez.`);
    }
    try {
      const selected = new DataTransfer();
      ready.forEach(file => selected.items.add(file));
      input.current.files = selected.files;
      if (total(Array.from(input.current.files ?? [])) !== after) throw new Error();
    } catch {
      if (before !== after || total(Array.from(input.current.files ?? [])) !== before) {
        return reject("Seu navegador não conseguiu preparar o vídeo. Selecione um vídeo menor ou use outro navegador.");
      }
    }
    setMessage(after < before
      ? `Envio reduzido de ${size(before)} para ${size(after)} · economia de ${Math.round((1 - after / before) * 100)}%`
      : "O vídeo original será enviado.");
    onBlocked(false);
  }

  return <div className="grid min-w-0 gap-2 rounded-xl border border-dashed bg-secondary/40 p-3.5 text-sm">
    <label htmlFor={id} className="flex items-center gap-2 font-medium"><Paperclip className="size-4 text-primary" aria-hidden="true" /> Fotos e vídeos</label>
    <span id={id + "-limits"} className="text-xs text-muted-foreground">Até 5 arquivos JPEG, PNG, WebP, MP4 ou WebM. Vídeos são otimizados neste aparelho quando possível. Com vídeo, até 4 MB no total após a compressão.</span>
    <Input ref={input} id={id} aria-describedby={id + "-limits"} name="files" type="file" disabled={disabled} multiple accept={mediaAccept}
      onChange={event => void prepare(Array.from(event.target.files ?? []), false)}
      className="h-auto min-h-10 min-w-0 overflow-hidden px-2 py-2 text-xs file:mr-3 file:font-semibold file:text-primary" />
    {hasVideo && <label className="flex min-h-9 items-center gap-2 text-xs">
      <input type="checkbox" className="size-4 accent-primary" checked={keep} disabled={disabled}
        onChange={event => void prepare(originals.current, event.target.checked)} /> Manter vídeos originais
    </label>}
    <div aria-live="polite" className="text-xs font-medium text-primary">{message}</div>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    {(processing || error) && <button type="button" className="min-h-10 justify-self-start text-sm font-medium text-primary underline"
      onClick={() => { if (input.current) input.current.value = ""; void prepare([], false); }}>
      {processing ? "Cancelar e limpar seleção" : "Limpar seleção"}
    </button>}
  </div>;
}
