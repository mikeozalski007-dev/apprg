// Short-lived token that lets a freshly signed-in document user upload the face photo.
// Pure module (Web Crypto only), so it can run in Deno and be unit tested.

export type DocType = "rg" | "cnh";

export interface FaceTokenData {
  docType: DocType;
  docId: string;
  expiresAt: number;
}

export const FACE_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signFaceToken(secret: string, docType: DocType, docId: string, now = Date.now()): Promise<string> {
  const payload = `${docType}.${docId}.${now + FACE_TOKEN_TTL_MS}`;
  return `${payload}.${await hmacHex(secret, payload)}`;
}

/** Returns the token data, or null when it is malformed, forged or expired. */
export async function verifyFaceToken(secret: string, token: unknown, now = Date.now()): Promise<FaceTokenData | null> {
  if (typeof token !== "string" || token.length > 200) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [docType, docId, exp, mac] = parts;
  if (docType !== "rg" && docType !== "cnh") return null;
  if (!/^[0-9a-f-]{36}$/i.test(docId) || !/^\d{10,15}$/.test(exp)) return null;
  const expected = await hmacHex(secret, `${docType}.${docId}.${exp}`);
  if (!safeEqual(expected, mac)) return null;
  const expiresAt = Number(exp);
  if (expiresAt <= now) return null;
  return { docType, docId, expiresAt };
}

/** True when the bytes start like a JPEG file. */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export const MAX_FACE_PHOTO_BYTES = 1_500_000;

/** Decodes a "data:image/jpeg;base64,..." string (or plain base64) into bytes. */
export function decodePhoto(input: string): Uint8Array | null {
  const raw = input.startsWith("data:") ? input.slice(input.indexOf(",") + 1) : input;
  if (raw.length === 0 || raw.length > MAX_FACE_PHOTO_BYTES * 1.4) return null;
  try {
    const binary = atob(raw);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}
