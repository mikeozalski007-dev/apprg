import { describe, it, expect } from "vitest";
import { generatePassword, normalizeCpf, resolveExpiresAt } from "../../supabase/functions/receive-rg/helpers";

describe("API de documentos", () => {
  it("gera senha de 6 dígitos", () => {
    for (let i = 0; i < 500; i++) expect(generatePassword()).toMatch(/^[1-9]\d{5}$/);
  });

  it("aceita CPF com 11 dígitos, com ou sem pontuação, e recusa os demais", () => {
    expect(normalizeCpf("123.456.789-09")).toBe("12345678909");
    expect(normalizeCpf("12345678909")).toBe("12345678909");
    expect(normalizeCpf("1234567890")).toBeNull();
    expect(normalizeCpf("")).toBeNull();
    expect(normalizeCpf(null)).toBeNull();
  });

  it("sem validade informada usa 60 dias; data inválida é recusada", () => {
    const now = Date.UTC(2026, 0, 1);
    expect(resolveExpiresAt(null, now)?.toISOString()).toBe("2026-03-02T00:00:00.000Z");
    expect(resolveExpiresAt("2027-12-31T23:59:59Z", now)?.toISOString()).toBe("2027-12-31T23:59:59.000Z");
    expect(resolveExpiresAt("não é data", now)).toBeNull();
  });
});
