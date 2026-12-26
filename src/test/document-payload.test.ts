import { describe, expect, it } from "vitest";
import { chooseLoginDocument, cropsByType, fullDocument, pendingDocument, releasedDocuments } from "../../supabase/functions/_shared/document-payload";

const row = {
  id: "1", cpf: "47858072889", full_name: "PEDRO", password: "123456",
  front_image_url: "f", back_image_url: "b", qr_code_image_url: "q", original_pdf_url: "p",
  photo_url: "ph", birth_date: "2000-01-01", mother_name: "MARIA", birthplace: "SP",
  expires_at: "2030-01-01", updated_at: "2026-01-01",
};

describe("document sent to the app", () => {
  it("holds the document back until the face is confirmed", () => {
    expect(pendingDocument(row, "rg")).toEqual({
      id: "1", cpf: "47858072889", full_name: "PEDRO",
      expires_at: "2030-01-01", updated_at: "2026-01-01", document_type: "rg",
    });
  });

  it("releases the document without the password after confirmation", () => {
    const doc = fullDocument(row, "cnh") as Record<string, unknown>;
    expect(doc.front_image_url).toBe("f");
    expect(doc.mother_name).toBe("MARIA");
    expect(doc.document_type).toBe("cnh");
    expect(doc).not.toHaveProperty("password");
  });
});

describe("one login opening RG and CNH Náutica", () => {
  const rg = { docType: "rg" as const, row: { ...row, id: "rg", login_generated_at: "2026-01-01T10:00:00Z", expires_at: "2030-01-01" } };
  const cnh = { docType: "cnh" as const, row: { ...row, id: "cnh", login_generated_at: "2026-01-02T10:00:00Z", expires_at: "2030-01-01" } };
  const now = new Date("2026-06-01T00:00:00Z");

  it("opens the document created last, here the CNH created after the RG", () => {
    expect(chooseLoginDocument([rg, cnh], now).opened?.docType).toBe("cnh");
    expect(chooseLoginDocument([cnh, rg], now).valid).toHaveLength(2);
  });

  it("opens the RG when both were generated at the same moment", () => {
    const same = { ...cnh, row: { ...cnh.row, login_generated_at: rg.row.login_generated_at } };
    expect(chooseLoginDocument([same, rg], now).opened?.docType).toBe("rg");
  });

  it("skips an expired document and reports expired only when none is left", () => {
    const old = { ...cnh, row: { ...cnh.row, expires_at: "2026-02-01" } };
    expect(chooseLoginDocument([rg, old], now).opened?.docType).toBe("rg");
    expect(chooseLoginDocument([old], now)).toMatchObject({ opened: null, expired: true });
    expect(chooseLoginDocument([], now)).toMatchObject({ opened: null, expired: false });
  });

  it("lists both documents for the wallet, RG first, without the password", () => {
    const list = releasedDocuments([cnh, rg]) as Array<Record<string, unknown>>;
    expect(list.map((d) => d.document_type)).toEqual(["rg", "cnh"]);
    expect(list[0]).not.toHaveProperty("password");
  });

  it("separates the crop settings of each document type", () => {
    const crops = cropsByType([{ name: "cnh", front_x: 1 }, { name: "default", front_x: 2 }]);
    expect(crops.rg).toEqual({ front_x: 2 });
    expect(crops.cnh).toEqual({ front_x: 1 });
    expect(cropsByType(null)).toEqual({ rg: null, cnh: null });
  });
});
