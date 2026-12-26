import { describe, it, expect } from "vitest";
import { firstName, getDocuments, getSession, initials, logout, saveLogin, selectDocument, type UserDoc } from "@/lib/session";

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

describe("carteira com RG e CNH Náutica", () => {
  const base = { cpf: "47858072889", full_name: "PEDRO", expires_at: "2030-01-01", updated_at: "2026-01-01" };
  const rg: UserDoc = { ...base, id: "rg1", document_type: "rg" };
  const cnh: UserDoc = { ...base, id: "cnh1", document_type: "cnh" };

  it("guarda os dois documentos e abre o escolhido com o recorte do seu tipo", () => {
    saveLogin(cnh, { front_x: 1 }, { documents: [rg, cnh], crops: { rg: { front_x: 2 }, cnh: { front_x: 1 } } });
    expect(getDocuments().map((d) => d.id)).toEqual(["rg1", "cnh1"]);
    expect(getSession()?.id).toBe("cnh1");

    expect(selectDocument("rg1")).toBe(true);
    expect(getSession()?.id).toBe("rg1");
    expect(JSON.parse(localStorage.getItem("rg_crop_settings") ?? "null")).toEqual({ front_x: 2 });
    expect(selectDocument("outro")).toBe(false);
  });

  it("sem lista, a carteira mostra só o documento da sessão; sair limpa tudo", () => {
    saveLogin(rg, null);
    expect(getDocuments().map((d) => d.id)).toEqual(["rg1"]);
    logout();
    expect(getDocuments()).toEqual([]);
    expect(getSession()).toBeNull();
  });
});

import { storeCrop } from "@/lib/session";

describe("recortes novos do painel do dono", () => {
  const rg = { id: "rg1", cpf: "1", full_name: "A", expires_at: "2999-01-01", document_type: "rg" } as unknown as UserDoc;
  const cnh = { id: "cnh1", cpf: "1", full_name: "A", expires_at: "2999-01-01", document_type: "cnh" } as unknown as UserDoc;
  it("o recorte novo do tipo aberto substitui o salvo no login, sem precisar entrar de novo", () => {
    saveLogin(rg, { front_x: 1 }, { documents: [rg, cnh], crops: { rg: { front_x: 1 }, cnh: { front_x: 2 } } });
    storeCrop("rg", { front_x: 9 }, "rg1");
    expect(JSON.parse(localStorage.getItem("rg_crop_settings")!)).toEqual({ front_x: 9 });
    selectDocument("cnh1");
    expect(JSON.parse(localStorage.getItem("rg_crop_settings")!)).toEqual({ front_x: 2 });
    selectDocument("rg1");
    expect(JSON.parse(localStorage.getItem("rg_crop_settings")!)).toEqual({ front_x: 9 });
    logout();
  });
  it("o recorte de outro tipo não troca o do documento aberto", () => {
    saveLogin(rg, { front_x: 1 }, { documents: [rg, cnh], crops: { rg: { front_x: 1 }, cnh: { front_x: 2 } } });
    storeCrop("cnh", { front_x: 7 });
    expect(JSON.parse(localStorage.getItem("rg_crop_settings")!)).toEqual({ front_x: 1 });
    selectDocument("cnh1");
    expect(JSON.parse(localStorage.getItem("rg_crop_settings")!)).toEqual({ front_x: 7 });
    logout();
  });
});
