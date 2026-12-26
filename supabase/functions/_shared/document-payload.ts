// What the end-user app receives about a document. Pure module: tested from src/test.

export type DocType = "rg" | "cnh";
type Row = Record<string, unknown>;

/** Everything the app shows once the login (and the face, when required) is confirmed. */
export function fullDocument(doc: Row, docType: DocType) {
  return {
    id: doc.id,
    cpf: doc.cpf,
    full_name: doc.full_name,
    front_image_url: doc.front_image_url,
    back_image_url: doc.back_image_url,
    qr_code_image_url: doc.qr_code_image_url,
    original_pdf_url: doc.original_pdf_url,
    photo_url: doc.photo_url ?? null,
    birth_date: doc.birth_date ?? null,
    mother_name: doc.mother_name ?? null,
    birthplace: doc.birthplace ?? null,
    expires_at: doc.expires_at,
    updated_at: doc.updated_at,
    document_type: docType,
  };
}

/** Only what the face screen needs: the document itself is released after the face is confirmed. */
export function pendingDocument(doc: Row, docType: DocType) {
  return {
    id: doc.id,
    cpf: doc.cpf,
    full_name: doc.full_name,
    expires_at: doc.expires_at,
    updated_at: doc.updated_at,
    document_type: docType,
  };
}

export const CROP_COLUMNS =
  "front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height, extra_x, extra_y, extra_width, extra_height";

// ---- One login (CPF + password) can open an RG and a CNH Náutica at the same time ----

export interface LoginCandidate {
  docType: DocType;
  row: Row;
}

const time = (value: unknown) => {
  const t = new Date(String(value ?? "")).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/**
 * Among the documents the CPF + password opens, the one whose login was generated last is the one
 * the app opens (the RG wins a tie). Expired documents never open; `expired` tells that the login
 * was right but every document it opens has expired.
 */
export function chooseLoginDocument(candidates: LoginCandidate[], now = new Date()) {
  const valid = candidates
    .filter((c) => time(c.row.expires_at) > now.getTime())
    .sort((a, b) => {
      const diff = time(b.row.login_generated_at) - time(a.row.login_generated_at);
      if (diff !== 0) return diff;
      return a.docType === b.docType ? 0 : a.docType === "rg" ? -1 : 1;
    });
  return { opened: valid[0] ?? null, valid, expired: candidates.length > 0 && valid.length === 0 };
}

/** Every valid document of the login for the wallet: RG first, then CNH Náutica. */
export function releasedDocuments(valid: LoginCandidate[]) {
  return [...valid]
    .sort((a, b) => (a.docType === b.docType ? 0 : a.docType === "rg" ? -1 : 1))
    .map((c) => fullDocument(c.row, c.docType));
}

/** Crop settings per document type, from the rows named "default" (RG) and "cnh". */
export function cropsByType(rows: Array<Row & { name?: unknown }> | null | undefined) {
  const find = (name: string) => {
    const hit = (rows ?? []).find((r) => r.name === name);
    if (!hit) return null;
    const { name: _name, ...crop } = hit;
    return crop;
  };
  return { rg: find("default"), cnh: find("cnh") };
}

export const CROP_COLUMNS_NAMED = `name, ${CROP_COLUMNS}`;
