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

import { cleanText, normalizeBirthDate } from "../../supabase/functions/receive-rg/helpers";

describe("dados pessoais enviados pela API", () => {
  it("aceita data de nascimento em ISO ou DD/MM/AAAA e devolve AAAA-MM-DD", () => {
    expect(normalizeBirthDate("1988-05-17")).toBe("1988-05-17");
    expect(normalizeBirthDate("17/05/1988")).toBe("1988-05-17");
    expect(normalizeBirthDate("1988-05-17T00:00:00Z")).toBe("1988-05-17");
  });
  it("recusa datas impossíveis, futuras ou em outro formato", () => {
    expect(normalizeBirthDate("31/02/2000")).toBeNull();
    expect(normalizeBirthDate("2999-01-01")).toBeNull();
    expect(normalizeBirthDate("ontem")).toBeNull();
    expect(normalizeBirthDate("")).toBeNull();
  });
  it("limpa espaços do texto e ignora vazio", () => {
    expect(cleanText("  Maria   Silva ")).toBe("Maria Silva");
    expect(cleanText("   ")).toBeNull();
    expect(cleanText(null)).toBeNull();
  });
});
