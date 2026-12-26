import { describe, it, expect } from "vitest";
import { firstName, initials } from "@/lib/session";

describe("saudação do usuário", () => {
  it("mostra só o primeiro nome, com a primeira letra maiúscula", () => {
    expect(firstName("PEDRO HENRIKY BARBOSA DE PAULA BASILIO")).toBe("Pedro");
    expect(firstName("  maria  silva ")).toBe("Maria");
  });
  it("sem nome não mostra nada", () => {
    expect(firstName(null)).toBe("");
    expect(firstName("")).toBe("");
  });
  it("iniciais usam o primeiro e o último nome", () => {
    expect(initials("Pedro Henriky Basilio")).toBe("PB");
    expect(initials("Maria")).toBe("M");
  });
});

import { formatBirthDate, formatPhone, getContact, isValidEmail, saveContact } from "@/lib/session";

describe("dados pessoais na tela", () => {
  it("mostra a data de nascimento como DD/MM/AAAA", () => {
    expect(formatBirthDate("1988-05-17")).toBe("17/05/1988");
    expect(formatBirthDate(null)).toBe("");
  });
  it("formata o telefone com DDD enquanto digita", () => {
    expect(formatPhone("17982228492")).toBe("(17) 98222-8492");
    expect(formatPhone("1732221234")).toBe("(17) 3222-1234");
  });
  it("valida e-mail", () => {
    expect(isValidEmail("a@b.com")).toBe(true);
    expect(isValidEmail("a@b")).toBe(false);
  });
  it("guarda o contato por CPF neste aparelho", () => {
    expect(getContact({ cpf: "111" })).toEqual({ phone: "", email: "", address: "" });
    saveContact({ cpf: "111" }, { phone: "(17) 98222-8492", email: "a@b.com", address: "Rua A" });
    expect(getContact({ cpf: "111" }).email).toBe("a@b.com");
    expect(getContact({ cpf: "222" }).email).toBe("");
  });
});
