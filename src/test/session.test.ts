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
