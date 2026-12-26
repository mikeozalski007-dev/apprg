// Pure helpers for the document API (no Deno globals, so they can be unit tested).

export type DocType = "rg" | "cnh";

const DEFAULT_VALIDITY_DAYS = 60;

/** 6-digit numeric password from a cryptographically secure source. */
export function generatePassword(): string {
  const buf = new Uint32Array(1);
  const limit = 4294967296 - (4294967296 % 900000); // avoid modulo bias
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return String(100000 + (buf[0] % 900000));
}

/** Digits only; null unless it is exactly 11 digits. */
export function normalizeCpf(value: unknown): string | null {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length === 11 ? digits : null;
}

/** Missing value -> default validity; invalid value -> null. */
export function resolveExpiresAt(value: unknown, now: number = Date.now()): Date | null {
  if (value === null || value === undefined || String(value).trim() === "") {
    return new Date(now + DEFAULT_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
  }
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseDocType(value: unknown): DocType | null {
  const v = String(value ?? "").toLowerCase().trim();
  if (["cnh", "cnh_nautica", "cnh-nautica", "cnh nautica", "cnh náutica", "nautica", "náutica"].includes(v)) return "cnh";
  if (["rg", "rg_digital", "rg-digital", "rg digital"].includes(v)) return "rg";
  return null;
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
