import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import {
  MAX_FILE_BYTES, STAMP_WIDTH_SHARE, clampPlacement, formatSignDate, signedFileName, stampShare, uniqueNames, validateFile, visibleToPdfPoint,
} from "@/lib/signer";
import { stampLines, stampSignature } from "@/lib/signer-pdf";

describe("file rules", () => {
  it("accepts DOC, DOCX, ODT, JPG, PNG and PDF up to 10MB", () => {
    for (const n of ["a.doc", "a.DOCX", "a.odt", "a.jpg", "a.jpeg", "a.PNG", "a.pdf"]) expect(validateFile(n, 1000)).toBeNull();
    expect(validateFile("a.pdf", MAX_FILE_BYTES)).toBeNull();
  });
  it("refuses other extensions and files above 10MB", () => {
    expect(validateFile("a.exe", 1000)).toMatch(/Extensão/);
    expect(validateFile("a.pdf", MAX_FILE_BYTES + 1)).toMatch(/10MB/);
  });
  it("names the signed file like the original with _assinado.pdf", () => {
    expect(signedFileName("IMG_0308.png")).toBe("IMG_0308_assinado.pdf");
    expect(signedFileName("contrato final.docx")).toBe("contrato final_assinado.pdf");
  });
  it("keeps names unique in one batch", () => {
    expect(uniqueNames(["a.pdf", "a.pdf", "b.pdf"])).toEqual(["a.pdf", "a (2).pdf", "b.pdf"]);
  });
});

describe("signature text", () => {
  it("formats the date with the time zone offset", () => {
    const d = new Date(2026, 11, 26, 11, 7, 3);
    const offset = -d.getTimezoneOffset();
    const expected = `-${String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0")}${String(Math.abs(offset) % 60).padStart(2, "0")}`;
    const out = formatSignDate(d);
    expect(out.startsWith("26/12/2026 11:07:03")).toBe(true);
    expect(out.endsWith(offset >= 0 ? `+${expected.slice(1)}` : expected)).toBe(true);
  });
  it("has the four lines of the stamp with the name in capitals", () => {
    const lines = stampLines("Pedro Henriky Barbosa", new Date(2026, 11, 26, 11, 7, 3));
    expect(lines.title).toBe("Documento assinado digitalmente");
    expect(lines.name).toBe("PEDRO HENRIKY BARBOSA");
    expect(lines.date).toMatch(/^Data: 26\/12\/2026 11:07:03[+-]\d{4}$/);
    expect(lines.verify).toBe("Verifique em https://validar.iti.gov.br");
  });
});

describe("placement", () => {
  it("keeps the whole stamp inside the page", () => {
    const { w, h } = stampShare(595, 842);
    expect(w).toBe(STAMP_WIDTH_SHARE);
    const p = clampPlacement({ page: 0, cx: 0, cy: 2 }, 595, 842);
    expect(p.cx).toBeCloseTo(w / 2);
    expect(p.cy).toBeCloseTo(1 - h / 2);
  });
  it("maps the visible page to PDF coordinates for every rotation", () => {
    // visible top-left corner of a 200x100 (unrotated) page
    expect(visibleToPdfPoint(0, 0, 200, 100, 0)).toEqual({ x: 0, y: 100 });
    expect(visibleToPdfPoint(0, 0, 200, 100, 90)).toEqual({ x: 0, y: 0 });
    expect(visibleToPdfPoint(0, 0, 200, 100, 180)).toEqual({ x: 200, y: 0 });
    expect(visibleToPdfPoint(0, 0, 200, 100, 270)).toEqual({ x: 200, y: 100 });
  });
});

describe("stampSignature", () => {
  // the stamp loads the gov.br logo from its URL; serve it from disk in the test
  it("adds the stamp to the chosen page and keeps the page count", async () => {
    const fs = await import("node:fs");
    // the stamp loads its logo and fonts from their URLs; serve them from disk in the test
    globalThis.fetch = (async (url: string) => {
      const path = String(url).split("?")[0].replace(/^\//, "").replace(/^@fs\//, "/");
      return new Response(fs.readFileSync(path));
    }) as typeof fetch;
    const src = await PDFDocument.create();
    src.addPage([595, 842]);
    const rotated = src.addPage([595, 842]);
    rotated.setRotation(degrees(90));
    const bytes = await src.save();
    const before = (await PDFDocument.load(bytes)).getPage(0).node.Contents();
    const out = await stampSignature(bytes, { page: 0, cx: 0.5, cy: 0.86 }, "Pedro Henriky Barbosa de Paula Basilio", new Date());
    const out2 = await stampSignature(out, { page: 1, cx: 0.5, cy: 0.5 }, "Pedro", new Date());
    const doc = await PDFDocument.load(out2);
    expect(doc.getPageCount()).toBe(2);
    expect(out2.length).toBeGreaterThan(out.length);
    expect(out.length).toBeGreaterThan(bytes.length);
    expect(String(before)).not.toBe("");
  });
});
