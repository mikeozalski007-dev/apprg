// PDF side of the digital signer: turns the chosen file into a PDF and stamps the signature on it.
// Everything runs on the device; the file is never uploaded.
import {
  PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix, type PDFFont,
} from "pdf-lib";
import JSZip from "jszip";
import govbrLogoUrl from "@/assets/govbr-logo-stamp.png";
import {
  STAMP_RATIO, STAMP_WIDTH_SHARE, extensionOf, formatSignDate, visibleToPdfPoint, type Placement,
} from "@/lib/signer";

export interface PreparedFile {
  bytes: Uint8Array;
  pageCount: number;
}

export class SignerFileError extends Error {}

const A4 = { w: 595.28, h: 841.89 };

async function validatePdf(bytes: Uint8Array): Promise<PreparedFile> {
  try {
    const doc = await PDFDocument.load(bytes);
    return { bytes, pageCount: doc.getPageCount() };
  } catch (err) {
    const msg = String((err as Error)?.message ?? "");
    if (/encrypt/i.test(msg)) throw new SignerFileError("Este PDF está protegido por senha e não pode ser assinado.");
    throw new SignerFileError("Não foi possível ler este PDF. O arquivo pode estar corrompido.");
  }
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* falls back to an <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new SignerFileError("Não foi possível ler esta imagem.");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

async function imageToPdf(file: File): Promise<PreparedFile> {
  const img = await decodeImage(file);
  const w = "naturalWidth" in img ? img.naturalWidth : img.width;
  const h = "naturalHeight" in img ? img.naturalHeight : img.height;
  const maxSide = 3000;
  const k = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext("2d")!;
  const isPng = extensionOf(file.name) === "png";
  if (!isPng) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, isPng ? "image/png" : "image/jpeg", 0.92));
  if (!blob) throw new SignerFileError("Não foi possível ler esta imagem.");
  const data = new Uint8Array(await blob.arrayBuffer());

  const pdf = await PDFDocument.create();
  const embedded = isPng ? await pdf.embedPng(data) : await pdf.embedJpg(data);
  const landscape = canvas.width > canvas.height;
  const pageW = landscape ? A4.h : A4.w;
  const pageH = landscape ? A4.w : A4.h;
  const margin = 24;
  const fit = Math.min((pageW - margin * 2) / embedded.width, (pageH - margin * 2) / embedded.height);
  const dw = embedded.width * fit;
  const dh = embedded.height * fit;
  const page = pdf.addPage([pageW, pageH]);
  page.drawImage(embedded, { x: (pageW - dw) / 2, y: (pageH - dh) / 2, width: dw, height: dh });
  return { bytes: await pdf.save(), pageCount: 1 };
}

// ---- Word and OpenDocument text ----

function paragraphsFromDocx(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const out: string[] = [];
  for (const p of Array.from(doc.getElementsByTagNameNS("*", "p"))) {
    let text = "";
    const walk = (node: Node) => {
      node.childNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        const el = n as Element;
        if (el.localName === "t") text += el.textContent ?? "";
        else if (el.localName === "tab") text += "    ";
        else if (el.localName === "br" || el.localName === "cr") text += "\n";
        else walk(el);
      });
    };
    walk(p);
    out.push(text);
  }
  return out;
}

function paragraphsFromOdt(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const out: string[] = [];
  const blocks = Array.from(doc.getElementsByTagNameNS("*", "p")).concat(Array.from(doc.getElementsByTagNameNS("*", "h")));
  blocks.sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
  for (const p of blocks) {
    let text = "";
    const walk = (node: Node) => {
      node.childNodes.forEach((n) => {
        if (n.nodeType === 3) text += n.textContent ?? "";
        else if (n.nodeType === 1) {
          const el = n as Element;
          if (el.localName === "s") text += " ".repeat(Number(el.getAttribute("text:c") ?? 1) || 1);
          else if (el.localName === "tab") text += "    ";
          else if (el.localName === "line-break") text += "\n";
          else walk(el);
        }
      });
    };
    walk(p);
    out.push(text);
  }
  return out;
}

function printable(font: PDFFont, text: string, cache: Map<string, string>): string {
  let out = "";
  for (const ch of text) {
    let r = cache.get(ch);
    if (r === undefined) {
      try { font.encodeText(ch); r = ch; } catch { r = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
      try { font.encodeText(r); } catch { r = "?"; }
      cache.set(ch, r);
    }
    out += r;
  }
  return out;
}

async function textToPdf(paragraphs: string[]): Promise<PreparedFile> {
  if (!paragraphs.some((p) => p.trim())) throw new SignerFileError("Não foi possível ler o texto deste arquivo.");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const size = 11;
  const lead = 15.5;
  const margin = 56;
  const maxW = A4.w - margin * 2;
  const cache = new Map<string, string>();
  let page = pdf.addPage([A4.w, A4.h]);
  let y = A4.h - margin;
  const newLine = () => {
    y -= lead;
    if (y < margin) { page = pdf.addPage([A4.w, A4.h]); y = A4.h - margin; }
  };
  for (const raw of paragraphs) {
    for (const line of raw.split("\n")) {
      const words = printable(font, line, cache).split(/(\s+)/).filter((w) => w.length > 0);
      let current = "";
      const flush = () => {
        if (current.trim()) page.drawText(current.trimEnd(), { x: margin, y, size, font, color: rgb(0.1, 0.1, 0.1) });
        newLine();
        current = "";
      };
      for (const w of words) {
        if (font.widthOfTextAtSize(current + w, size) > maxW && current.trim()) flush();
        if (font.widthOfTextAtSize(w, size) > maxW) {
          // a single very long word: break it by characters
          for (const ch of w) {
            if (font.widthOfTextAtSize(current + ch, size) > maxW) flush();
            current += ch;
          }
        } else current += w;
      }
      flush();
    }
    y -= 4; // space between paragraphs
  }
  return { bytes: await pdf.save(), pageCount: pdf.getPageCount() };
}

async function officeToPdf(file: File, ext: string): Promise<PreparedFile> {
  const buffer = await file.arrayBuffer();
  const head = new Uint8Array(buffer, 0, 2);
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  if (!isZip) {
    throw new SignerFileError(
      ext === "doc"
        ? "Este arquivo .DOC antigo não pôde ser lido. Salve-o como PDF ou DOCX e tente novamente."
        : "Não foi possível ler este arquivo. Salve-o como PDF e tente novamente.",
    );
  }
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(buffer); } catch { throw new SignerFileError("Não foi possível ler este arquivo."); }
  const docxPart = zip.file("word/document.xml");
  const odtPart = zip.file("content.xml");
  if (docxPart) return textToPdf(paragraphsFromDocx(await docxPart.async("string")));
  if (odtPart) return textToPdf(paragraphsFromOdt(await odtPart.async("string")));
  throw new SignerFileError("Não foi possível ler este arquivo. Salve-o como PDF e tente novamente.");
}

/** Converts any accepted file into a PDF (what is shown, positioned and signed). */
export async function prepareFile(file: File): Promise<PreparedFile> {
  const ext = extensionOf(file.name);
  if (ext === "pdf") return validatePdf(new Uint8Array(await file.arrayBuffer()));
  if (ext === "jpg" || ext === "jpeg" || ext === "png") return imageToPdf(file);
  return officeToPdf(file, ext);
}

// ---- Signature stamp ----

const DESIGN_W = 310;
const DESIGN_H = DESIGN_W / STAMP_RATIO;

let logoBytes: Promise<Uint8Array> | null = null;
function loadLogo(): Promise<Uint8Array> {
  logoBytes ??= fetch(govbrLogoUrl).then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b));
  return logoBytes;
}

export function stampLines(name: string, when: Date) {
  return {
    title: "Documento assinado digitalmente",
    name: name.trim().toUpperCase(),
    date: `Data: ${formatSignDate(when)}`,
    verify: "Verifique em https://validar.iti.gov.br",
  };
}

/** Writes the "Documento assinado digitalmente" stamp on the chosen spot and returns the new PDF. */
export async function stampSignature(
  pdfBytes: Uint8Array, placement: Placement, signerName: string, when: Date,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(pdfBytes);
  const pages = pdf.getPages();
  const page = pages[Math.min(Math.max(0, placement.page), pages.length - 1)];
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(await loadLogo());
  const cache = new Map<string, string>();
  const lines = stampLines(printable(bold, signerName, cache), when);

  const crop = page.getCropBox();
  const rotation = page.getRotation().angle;
  const sideways = rotation % 180 !== 0;
  const visibleW = sideways ? crop.height : crop.width;
  const visibleH = sideways ? crop.width : crop.height;

  const stampW = STAMP_WIDTH_SHARE * visibleW;
  const scale = stampW / DESIGN_W;
  const stampH = DESIGN_H * scale;
  const dxLeft = placement.cx * visibleW - stampW / 2;
  const dyBottom = placement.cy * visibleH + stampH / 2;
  const origin = visibleToPdfPoint(dxLeft, dyBottom, crop.width, crop.height, rotation);
  const ox = crop.x + origin.x;
  const oy = crop.y + origin.y;
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad) * scale;
  const sin = Math.sin(rad) * scale;

  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(cos, sin, -sin, cos, ox, oy));

  const logoH = 30;
  const logoW = logoH * (logo.width / logo.height);
  page.drawImage(logo, { x: 0, y: (DESIGN_H - logoH) / 2, width: logoW, height: logoH });

  const textX = logoW + 8;
  const avail = DESIGN_W - textX;
  const gray = rgb(0.33, 0.33, 0.33);
  const dark = rgb(0.08, 0.08, 0.08);
  page.drawText(lines.title, { x: textX, y: 46, size: 7.6, font: regular, color: gray });
  let nameSize = Math.min(9.2, (avail / bold.widthOfTextAtSize(lines.name, 1)) * 0.995);
  let nameText = lines.name;
  if (nameSize < 5.2) {
    nameSize = 5.2;
    while (nameText.length > 3 && bold.widthOfTextAtSize(`${nameText}...`, nameSize) > avail) nameText = nameText.slice(0, -1);
    nameText = `${nameText.trimEnd()}...`;
  }
  page.drawText(nameText, { x: textX, y: 34, size: nameSize, font: bold, color: dark });
  page.drawText(lines.date, { x: textX, y: 22.5, size: 7.6, font: regular, color: gray });
  page.drawText(lines.verify, { x: textX, y: 11.5, size: 7.6, font: regular, color: gray });

  page.pushOperators(popGraphicsState());
  return pdf.save();
}
