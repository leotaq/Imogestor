import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { fileTypeFromBuffer } from "file-type";
import type { MediaType } from "@/generated/prisma/enums";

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

export async function prepareMedia(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
  if (!detected || !isExtension(detected.ext) || detected.mime !== mediaTypes[detected.ext].mime) return null;
  const id = randomUUID();
  const key = `${id}.${detected.ext}`;
  return { id, key, bytes, url: `/api/anexos/${key}`, fileType: mediaTypes[detected.ext].type };
}

function localPath(key: string) {
  if (!parseMediaKey(key)) throw new Error("Identificador de anexo inválido.");
  const root = process.env.UPLOAD_DIR || (process.env.NODE_ENV === "development" ? "public/uploads" : ".data/uploads");
  return path.resolve(root, key);
}

export interface MediaStorage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  remove(key: string): Promise<void>;
  size(key: string): Promise<number>;
  read(key: string, range?: { start: number; end: number }): ReadableStream<Uint8Array>;
}

export const mediaStorage: MediaStorage = {
  async put(key, bytes) {
    const filePath = localPath(key);
    await mkdir(path.dirname(filePath), { recursive: true });
    const file = await open(/* turbopackIgnore: true */ filePath, "wx");
    try {
      await file.writeFile(bytes);
      await file.close();
    } catch (error) {
      await file.close().catch(() => undefined);
      await rm(filePath, { force: true });
      throw error;
    }
  },
  async remove(key) {
    await rm(localPath(key), { force: true });
  },
  async size(key) {
    return (await stat(/* turbopackIgnore: true */ localPath(key))).size;
  },
  read(key, range) {
    return Readable.toWeb(createReadStream(/* turbopackIgnore: true */ localPath(key), range)) as ReadableStream<Uint8Array>;
  },
};
