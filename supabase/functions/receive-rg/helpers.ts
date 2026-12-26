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

export const MAX_PASSWORD_LENGTH = 64;

/**
 * Login password for a document: any text the caller chose (1 to 64 characters, no strength rules).
 * Missing or blank -> a random 6-digit password. Too long or with control characters -> null.
 */
export function resolvePassword(value: unknown): { password: string; custom: boolean } | null {
  const text = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  if (!text) return { password: generatePassword(), custom: false };
  if (text.length > MAX_PASSWORD_LENGTH || /[\u0000-\u001f\u007f]/.test(text)) return null;
  return { password: text, custom: true };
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

/** Date as "YYYY-MM-DD". Accepts ISO ("1990-05-17", "1990-05-17T00:00:00Z") or Brazilian ("17/05/1990"); anything else -> null. */
export function normalizeBirthDate(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  let y: number, m: number, d: number;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (match) {
    y = +match[1]; m = +match[2]; d = +match[3];
  } else {
    match = text.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
    if (!match) return null;
    d = +match[1]; m = +match[2]; y = +match[3];
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  if (y < 1900 || date.getTime() > Date.now()) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Trimmed text with single spaces; empty or too long -> null. */
export function cleanText(value: unknown, maxLength = 200): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  return text && text.length <= maxLength ? text : null;
}
