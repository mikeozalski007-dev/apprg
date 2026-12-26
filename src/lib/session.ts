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

export function isExpired(doc: UserDoc): boolean {
  return new Date(doc.expires_at).getTime() <= Date.now();
}

export function docTitle(doc: UserDoc): string {
  return doc.document_type === "cnh" ? "CNH Náutica" : "Carteira de Identidade";
}

export function logout() {
  const doc = getSession();
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem("rg_crop_settings");
  localStorage.removeItem("rg_needs_processing");
  if (doc) {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(`rg_images_${doc.id}_`)) localStorage.removeItem(key);
    }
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
    const size = 320;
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
    localStorage.setItem(AVATAR_PREFIX + doc.cpf, canvas.toDataURL("image/jpeg", 0.85));
    window.dispatchEvent(new Event(AVATAR_EVENT));
  } finally {
    URL.revokeObjectURL(url);
  }
}
