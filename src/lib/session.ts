// Session of the end user (document login), kept on the device after sign-in.

export interface UserDoc {
  id: string;
  cpf: string;
  full_name: string | null;
  front_image_url?: string | null;
  back_image_url?: string | null;
  qr_code_image_url?: string | null;
  original_pdf_url?: string | null;
  photo_url?: string | null;
  birth_date?: string | null;
  mother_name?: string | null;
  birthplace?: string | null;
  expires_at: string;
  updated_at: string;
  document_type?: "rg" | "cnh";
}

const SESSION_KEY = "rg_session";
const AVATAR_PREFIX = "rg_avatar_";
export const AVATAR_EVENT = "rg-avatar-changed";

/** "PEDRO HENRIKY BARBOSA" -> "Pedro". Empty when there is no name. */
export function firstName(fullName: string | null | undefined): string {
  const first = String(fullName ?? "").trim().split(/\s+/)[0] ?? "";
  if (!first) return "";
  return first.charAt(0).toLocaleUpperCase("pt-BR") + first.slice(1).toLocaleLowerCase("pt-BR");
}

export function initials(fullName: string | null | undefined): string {
  const parts = String(fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const a = parts[0].charAt(0);
  const b = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";
  return (a + b).toLocaleUpperCase("pt-BR");
}

export function getSession(): UserDoc | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const doc = JSON.parse(raw) as UserDoc;
    return doc && doc.id && doc.cpf ? doc : null;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

const DOCS_KEY = "rg_documents";
const CROPS_KEY = "rg_crops";

type DocKind = "rg" | "cnh";

export interface LoginExtras {
  /** Every document this login opens (RG and/or CNH Náutica), released together. */
  documents?: UserDoc[] | null;
  /** Crop settings of each document type. */
  crops?: Partial<Record<DocKind, unknown>> | null;
}

/** Makes one document the one shown by the app (document screen, name, signer). */
function activate(doc: UserDoc, cropSettings: unknown) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(doc));
  if (cropSettings) localStorage.setItem("rg_crop_settings", JSON.stringify(cropSettings));
  else localStorage.removeItem("rg_crop_settings");
  // The pages are cut from the PDF on the device only when the images did not come ready.
  if (doc.original_pdf_url && (!doc.front_image_url || !doc.back_image_url || !doc.qr_code_image_url)) {
    localStorage.setItem("rg_needs_processing", "true");
  } else {
    localStorage.removeItem("rg_needs_processing");
  }
}

/** Saves what the server released after sign-in (or after the face was confirmed). */
export function saveLogin(doc: UserDoc, cropSettings: unknown, extras?: LoginExtras) {
  activate(doc, cropSettings);
  const docs = extras?.documents?.filter((d) => d && d.id) ?? [];
  if (docs.length > 0) localStorage.setItem(DOCS_KEY, JSON.stringify(docs));
  else localStorage.removeItem(DOCS_KEY);
  if (extras?.crops) localStorage.setItem(CROPS_KEY, JSON.stringify(extras.crops));
  else localStorage.removeItem(CROPS_KEY);
}

/** Documents the login opens, for the wallet: RG first, then CNH Náutica. */
export function getDocuments(): UserDoc[] {
  try {
    const raw = localStorage.getItem(DOCS_KEY);
    const list = raw ? (JSON.parse(raw) as UserDoc[]) : [];
    if (Array.isArray(list) && list.length > 0) return list;
  } catch {
    localStorage.removeItem(DOCS_KEY);
  }
  const current = getSession();
  return current ? [current] : [];
}

/** Opens one of the wallet's documents; false when it is not one of them. */
export function selectDocument(id: string): boolean {
  const doc = getDocuments().find((d) => d.id === id);
  if (!doc) return false;
  let crop: unknown = null;
  try {
    const crops = JSON.parse(localStorage.getItem(CROPS_KEY) ?? "null") as Partial<Record<DocKind, unknown>> | null;
    crop = crops?.[doc.document_type === "cnh" ? "cnh" : "rg"] ?? null;
  } catch { /* no crop */ }
  if (!crop && getSession()?.id === doc.id) {
    // Older session saved before the wallet held several documents: keep its crop.
    return true;
  }
  activate(doc, crop);
  return true;
}

/** Keeps the latest crop settings of a document type (and of the open document, when it is that type). */
export function storeCrop(kind: DocKind, crop: unknown, openDocId?: string) {
  if (!crop) return;
  try {
    const crops = (JSON.parse(localStorage.getItem(CROPS_KEY) ?? "null") ?? {}) as Partial<Record<DocKind, unknown>>;
    crops[kind] = crop;
    localStorage.setItem(CROPS_KEY, JSON.stringify(crops));
  } catch {
    localStorage.setItem(CROPS_KEY, JSON.stringify({ [kind]: crop }));
  }
  const open = getSession();
  if (open && (!openDocId || open.id === openDocId) && (open.document_type === "cnh" ? "cnh" : "rg") === kind) {
    localStorage.setItem("rg_crop_settings", JSON.stringify(crop));
  }
}

export function isExpired(doc: UserDoc): boolean {
  return new Date(doc.expires_at).getTime() <= Date.now();
}

export function docTitle(doc: UserDoc): string {
  return doc.document_type === "cnh" ? "CNH Náutica" : "Carteira de Identidade";
}

// ---- Face recognition pending after the first access of a generated login ----

const FACE_TOKEN_KEY = "rg_face_token";

export function getFaceToken(): string | null {
  try {
    return localStorage.getItem(FACE_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setFaceToken(token: string) {
  localStorage.setItem(FACE_TOKEN_KEY, token);
}

export function clearFaceToken() {
  localStorage.removeItem(FACE_TOKEN_KEY);
}

export function logout() {
  const ids = new Set(getDocuments().map((d) => d.id));
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(DOCS_KEY);
  localStorage.removeItem(CROPS_KEY);
  localStorage.removeItem(FACE_TOKEN_KEY);
  localStorage.removeItem("rg_crop_settings");
  localStorage.removeItem("rg_needs_processing");
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key && [...ids].some((id) => key.startsWith(`rg_images_${id}_`))) localStorage.removeItem(key);
  }
}

// ---- Profile photo chosen by the user on this device ----

export function getLocalAvatar(doc: UserDoc): string | null {
  try {
    return localStorage.getItem(AVATAR_PREFIX + doc.cpf);
  } catch {
    return null;
  }
}

export function avatarSrc(doc: UserDoc): string | null {
  return getLocalAvatar(doc) || doc.photo_url || null;
}

export function removeLocalAvatar(doc: UserDoc) {
  localStorage.removeItem(AVATAR_PREFIX + doc.cpf);
  window.dispatchEvent(new Event(AVATAR_EVENT));
}

/** Crops the picture to a centred square, shrinks it and stores it on the device. */
export async function saveLocalAvatar(doc: UserDoc, file: File): Promise<void> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      el.src = url;
    });
    const size = 640;
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side,
      0, 0, size, size,
    );
    localStorage.setItem(AVATAR_PREFIX + doc.cpf, canvas.toDataURL("image/jpeg", 0.88));
    window.dispatchEvent(new Event(AVATAR_EVENT));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---- Birth date and contact data ----

/** "1988-05-17" -> "17/05/1988"; anything else -> "". */
export function formatBirthDate(value: string | null | undefined): string {
  const m = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export interface ContactData {
  phone: string;
  email: string;
  address: string;
}

const CONTACT_PREFIX = "rg_contact_";
const EMPTY_CONTACT: ContactData = { phone: "", email: "", address: "" };

/** Contact data the user typed on this device (phone, e-mail, address). */
export function getContact(doc: Pick<UserDoc, "cpf">): ContactData {
  try {
    const raw = localStorage.getItem(CONTACT_PREFIX + doc.cpf);
    if (!raw) return { ...EMPTY_CONTACT };
    const parsed = JSON.parse(raw) as Partial<ContactData>;
    return {
      phone: String(parsed.phone ?? ""),
      email: String(parsed.email ?? ""),
      address: String(parsed.address ?? ""),
    };
  } catch {
    return { ...EMPTY_CONTACT };
  }
}

export function saveContact(doc: Pick<UserDoc, "cpf">, data: ContactData) {
  localStorage.setItem(CONTACT_PREFIX + doc.cpf, JSON.stringify(data));
}

/** "17982228492" -> "(17) 98222-8492" while typing. */
export function formatPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
