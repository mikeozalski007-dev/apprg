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
