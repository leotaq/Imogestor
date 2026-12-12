import { randomUUID } from "node:crypto";
import { StorageClient } from "@supabase/storage-js";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";
import type { MediaType } from "@/generated/prisma/enums";
import { documentLimit } from "@/lib/finance";

const mediaTypes = {
  jpg: { mime: "image/jpeg", type: "IMAGE" },
  png: { mime: "image/png", type: "IMAGE" },
  webp: { mime: "image/webp", type: "IMAGE" },
  mp4: { mime: "video/mp4", type: "VIDEO" },
  webm: { mime: "video/webm", type: "VIDEO" },
} satisfies Record<string, { mime: string; type: MediaType }>;

type Extension = keyof typeof mediaTypes;
const isExtension = (value: string): value is Extension => Object.hasOwn(mediaTypes, value);
const keyPattern = /^([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\.([a-z0-9]+)$/;

export function parseMediaKey(value: string) {
  const match = keyPattern.exec(value);
  if (!match || !isExtension(match[2])) return null;
  return { key: value, id: match[1], ...mediaTypes[match[2]] };
}

async function optimizeImage(bytes: Buffer, fiscal: boolean) {
  const edge = fiscal ? 3000 : 2048;
  const optimized = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .autoOrient().resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
    .webp({ quality: fiscal ? 94 : 83, effort: 4 }).toBuffer();
  return optimized.length < bytes.length ? optimized : null;
}

async function prepareFile(file: File, fiscal: boolean) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
  if (fiscal && detected?.mime === "application/pdf" && bytes.subarray(0, 5).toString() === "%PDF-" &&
      bytes.subarray(-1024).includes("%%EOF")) {
    return { bytes, mime: detected.mime, ext: "pdf", type: "DOCUMENT" } as const;
  }
  if (!detected || !isExtension(detected.ext) || detected.mime !== mediaTypes[detected.ext].mime) return null;
  const type = mediaTypes[detected.ext].type;
  if (type === "IMAGE") {
    const smaller = await optimizeImage(bytes, fiscal);
    if (smaller) return { bytes: smaller, mime: "image/webp", ext: "webp", type };
  } else if (fiscal) return null;
  return { bytes, mime: detected.mime, ext: detected.ext, type };
}

export async function prepareDocument(file: File) {
  if (!file.size || file.size > documentLimit) return null;
  return prepareFile(file, true).catch(() => null);
}

export async function prepareMedia(file: File) {
  const item = await prepareFile(file, false).catch(() => null);
  if (!item || item.type === "DOCUMENT") return null;
  const id = randomUUID();
  const key = `${id}.${item.ext}`;
  return { id, key, bytes: item.bytes, url: `/api/anexos/${key}`, fileType: item.type };
}

function bucket() {
  const key = process.env.NOVABASE_STORAGE_KEY?.trim();
  if (!key) throw new Error("Storage não configurado.");
  return new StorageClient("https://pfakuvnuyixebvtmwmgu.supabase.co/storage/v1", { apikey: key })
    .from("imogestor-private");
}

async function put(path: string, bytes: Uint8Array, mime: string) {
  const { error } = await bucket().upload(path, bytes, { contentType: mime, cacheControl: "0", upsert: false });
  if (error) throw new Error("Falha ao armazenar o arquivo.");
}

async function remove(path: string) {
  const { error } = await bucket().remove([path]);
  if (error) throw new Error("Falha ao remover o arquivo.");
}

async function download(path: string) {
  const { data, error } = await bucket().download(path);
  if (error) throw new Error("Arquivo indisponível.");
  return data;
}

function mediaPath(key: string) {
  if (!parseMediaKey(key)) throw new Error("Identificador de anexo inválido.");
  return "ordens/" + key;
}

export const mediaStorage = {
  put(key: string, bytes: Uint8Array) {
    return put(mediaPath(key), bytes, parseMediaKey(key)!.mime);
  },
  remove(key: string) { return remove(mediaPath(key)); },
  async size(key: string) {
    const { data, error } = await bucket().info(mediaPath(key));
    if (error) throw new Error("Anexo indisponível.");
    return data.size ?? 0;
  },
  async read(key: string, range?: { start: number; end: number }) {
    const file = await download(mediaPath(key));
    return (range ? file.slice(range.start, range.end + 1) : file).stream();
  },
};

function documentPath(id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Identificador inválido.");
  return "financeiro/" + id;
}

export const documentStorage = {
  put: (id: string, bytes: Uint8Array, mime: string) => put(documentPath(id), bytes, mime),
  remove: (id: string) => remove(documentPath(id)),
  read: (id: string) => download(documentPath(id)),
};
