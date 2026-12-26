// Pure rules of the digital signer: signature text, placement maths, file names and limits.

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EXTENSIONS = ["doc", "docx", "odt", "jpg", "jpeg", "png", "pdf"] as const;

/** Signature stamp width as a share of the page width, and its width/height ratio. */
export const STAMP_WIDTH_SHARE = 0.42;
export const STAMP_RATIO = 388 / 104;

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

export function validateFile(name: string, size: number): string | null {
  if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(extensionOf(name))) {
    return "Extensão de arquivo não permitida. Escolha um arquivo .DOC, .DOCX, .ODT, .JPG, .PNG ou .PDF.";
  }
  if (size <= 0) return "O arquivo está vazio.";
  if (size > MAX_FILE_BYTES) return "O arquivo é maior que 10MB.";
  return null;
}

/** "IMG_0308.png" -> "IMG_0308_assinado.pdf" */
export function signedFileName(name: string): string {
  const i = name.lastIndexOf(".");
  const base = (i > 0 ? name.slice(0, i) : name).trim() || "documento";
  return `${base}_assinado.pdf`;
}

/** Makes names unique inside one batch: a.pdf, a (2).pdf ... */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const count = (seen.get(n) ?? 0) + 1;
    seen.set(n, count);
    if (count === 1) return n;
    const i = n.lastIndexOf(".");
    return i > 0 ? `${n.slice(0, i)} (${count})${n.slice(i)}` : `${n} (${count})`;
  });
}

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "26/12/2026 11:07:03-0300", in the signer's local time zone. */
export function formatSignDate(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return (
    `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}${pad(abs % 60)}`
  );
}

export interface Placement {
  /** zero-based page index */
  page: number;
  /** centre of the stamp, 0..1 from the top-left of the visible page */
  cx: number;
  cy: number;
}

/** Stamp size as a share of the visible page, for a page of the given proportions. */
export function stampShare(pageWidth: number, pageHeight: number): { w: number; h: number } {
  const w = STAMP_WIDTH_SHARE;
  return { w, h: (w * pageWidth) / STAMP_RATIO / pageHeight };
}

/** Keeps the whole stamp inside the page. */
export function clampPlacement(p: Placement, pageWidth: number, pageHeight: number): Placement {
  const { w, h } = stampShare(pageWidth, pageHeight);
  return {
    page: p.page,
    cx: Math.min(1 - w / 2, Math.max(w / 2, p.cx)),
    cy: Math.min(1 - h / 2, Math.max(h / 2, p.cy)),
  };
}

/**
 * Converts a point of the page as the user sees it (top-left origin, `rotation` clockwise) into PDF
 * coordinates of the unrotated page (bottom-left origin). `width`/`height` are the unrotated page size.
 */
export function visibleToPdfPoint(
  dx: number, dy: number, width: number, height: number, rotation: number,
): { x: number; y: number } {
  const r = ((rotation % 360) + 360) % 360;
  let x: number;
  let yTop: number;
  if (r === 90) { yTop = height - dx; x = dy; }
  else if (r === 180) { x = width - dx; yTop = height - dy; }
  else if (r === 270) { yTop = dx; x = width - dy; }
  else { x = dx; yTop = dy; }
  return { x, y: height - yTop };
}
