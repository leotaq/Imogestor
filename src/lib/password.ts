import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
const keyLength = 64;

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(password, salt);
  return `scrypt:${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, hash?: string): Promise<boolean> {
  const match = hash?.match(/^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/);
  const salt = match?.[1] ?? "0".repeat(32);
  const expectedKey = Buffer.from(match?.[2] ?? "0".repeat(128), "hex");
  const candidateKey = await deriveKey(password, salt);
  return timingSafeEqual(candidateKey, expectedKey) && Boolean(match);
}
