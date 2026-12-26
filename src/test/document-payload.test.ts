import { describe, expect, it } from "vitest";
import { fullDocument, pendingDocument } from "../../supabase/functions/_shared/document-payload";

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
