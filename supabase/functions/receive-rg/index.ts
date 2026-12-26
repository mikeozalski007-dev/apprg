import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { type DocSource, extractDocumentData } from "./extractor.ts";
import { publicStorageUrl } from "../_shared/storage-url.ts";
import { shouldExtractDocument } from "./extraction-policy.ts";
import {
  type DocType,
  base64ToUint8Array,
  cleanText,
  normalizeBirthDate,
  normalizeCpf,
  parseDocType,
  resolveExpiresAt,
  resolvePassword,
} from "./helpers.ts";

declare const EdgeRuntime: { waitUntil?: (promise: Promise<unknown>) => void } | undefined;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-key, api-key, x-document-type, x-doc-type, x-requested-with",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

// One client for the whole instance: reused by every request it serves.
const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

// Storage bucket is private: we persist long-lived signed URLs so the app
// and the admin panel can render/download the files directly.
const SIGNED_URL_TTL = 60 * 60 * 24 * 365 * 10; // 10 years

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getDocTypeFromRequest(req: Request): DocType | null {
  const headerType = parseDocType(req.headers.get("x-document-type") ?? req.headers.get("x-doc-type"));
  if (headerType) return headerType;

  const url = new URL(req.url);
  const queryType = parseDocType(
    url.searchParams.get("document_type") ?? url.searchParams.get("documentType") ?? url.searchParams.get("tipo") ?? url.searchParams.get("type"),
  );
  if (queryType) return queryType;

  const path = url.pathname.toLowerCase();
  if (path.includes("/cnh") || path.includes("receive-cnh")) return "cnh";
  if (path.includes("/rg")) return "rg";
  return null;
}

type Payload = File | string | null;

interface ParsedRequest {
  cpf: unknown;
  fullName: string | null;
  expiresAtParam: unknown;
  pdf: Payload;
  front: Payload;
  back: Payload;
  qr: Payload;
  photo: Payload;
  birthDate: unknown;
  motherName: string | null;
  birthplace: string | null;
  documentType: DocType;
  password: unknown;
}

function asFile(value: FormDataEntryValue | null): Payload {
  if (value instanceof File) return value.size > 0 ? value : null;
  if (typeof value === "string" && value.trim()) return value; // base64 sent as a form field
  return null;
}

function asText(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  return text ? text : null;
}

async function parseRequest(req: Request): Promise<ParsedRequest> {
  const contentType = req.headers.get("content-type") || "";
  const requestDocType = getDocTypeFromRequest(req) ?? "rg";

  if (contentType.includes("multipart/form-data") || contentType.includes("application/x-www-form-urlencoded")) {
    const f = await req.formData();
    const pick = (...names: string[]) => {
      for (const n of names) { const v = f.get(n); if (v !== null && v !== "") return v; }
      return null;
    };
    return {
      cpf: pick("cpf", "login", "username"),
      fullName: asText(pick("full_name", "fullName", "nome")),
      expiresAtParam: pick("expires_at", "expiresAt"),
      pdf: asFile(pick("pdf", "file", "document", "pdf_base64", "pdfBase64")),
      front: asFile(pick("front_image", "frontImage", "front_image_base64", "frontImageBase64")),
      back: asFile(pick("back_image", "backImage", "back_image_base64", "backImageBase64")),
      qr: asFile(pick("qr_image", "qrImage", "qr_image_base64", "qrImageBase64")),
      photo: asFile(pick("photo", "foto", "photo_image", "photoImage", "photo_base64", "photoBase64", "foto_base64")),
      birthDate: pick("birth_date", "birthDate", "data_nascimento", "dataNascimento", "nascimento"),
      motherName: asText(pick("mother_name", "motherName", "nome_mae", "nomeMae", "mae", "mãe")),
      birthplace: asText(pick("birthplace", "naturalidade", "birth_place", "birthPlace")),
      documentType: parseDocType(pick("document_type", "documentType", "tipo", "type")) ?? requestDocType,
      password: pick("password", "senha", "pass", "login_password", "senha_login"),
    };
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch { body = {}; }

  const pick = (...names: string[]) => {
    for (const n of names) { const v = asText(body[n]); if (v) return v; }
    return null;
  };
  return {
    cpf: pick("cpf", "login", "username"),
    fullName: pick("full_name", "fullName", "nome"),
    expiresAtParam: pick("expires_at", "expiresAt"),
    pdf: pick("pdf_base64", "pdfBase64", "pdf"),
    front: pick("front_image_base64", "frontImageBase64", "front_image", "frontImage"),
    back: pick("back_image_base64", "backImageBase64", "back_image", "backImage"),
    qr: pick("qr_image_base64", "qrImageBase64", "qr_image", "qrImage"),
    photo: pick("photo_base64", "photoBase64", "foto_base64", "photo", "foto", "photo_image", "photoImage"),
    birthDate: pick("birth_date", "birthDate", "data_nascimento", "dataNascimento", "nascimento"),
    motherName: pick("mother_name", "motherName", "nome_mae", "nomeMae", "mae", "mãe"),
    birthplace: pick("birthplace", "naturalidade", "birth_place", "birthPlace"),
    documentType: parseDocType(body.document_type ?? body.documentType ?? body.tipo ?? body.type) ?? requestDocType,
    password: pick("password", "senha", "pass", "login_password", "senha_login"),
  };
}

async function uploadFile(path: string, payload: File | string, fallbackType: string): Promise<string> {
  const data = typeof payload === "string" ? base64ToUint8Array(payload) : payload;
  const contentType = typeof payload === "string" ? fallbackType : (payload.type || fallbackType);
  const { data: uploadData, error } = await supabase.storage.from("rg-images")
    .upload(path, data, { contentType, upsert: true });
  if (error || !uploadData) { console.error("Upload error:", path, error); return ""; }
  const { data: signed, error: signError } = await supabase.storage
    .from("rg-images").createSignedUrl(uploadData.path, SIGNED_URL_TTL);
  if (signError) { console.error("Sign error:", path, signError); return ""; }
  return publicStorageUrl(signed?.signedUrl || "", Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_PUBLIC_URL"));
}

async function payloadBytes(payload: File | string): Promise<Uint8Array> {
  return typeof payload === "string" ? base64ToUint8Array(payload) : new Uint8Array(await payload.arrayBuffer());
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ success: false, message: "Método não permitido. Use POST." }, 405);
  }

  try {
    const authHeader = req.headers.get("authorization") || "";
    const apiKey = (
      req.headers.get("x-api-key") ||
      req.headers.get("api-key") ||
      req.headers.get("apikey") ||
      authHeader.replace(/^Bearer\s+/i, "")
    ).trim();
    if (!apiKey) {
      return json({ success: false, message: "API key é obrigatória. Envie no header x-api-key." }, 401);
    }

    const {
      cpf, fullName, expiresAtParam, pdf, front, back, qr, photo, birthDate, motherName, birthplace, documentType, password: passwordParam,
    } = await parseRequest(req);

    const loginCpf = normalizeCpf(cpf);
    if (!loginCpf) {
      const empty = !String(cpf ?? "").replace(/\D/g, "");
      return json({
        success: false,
        document_type: documentType,
        message: empty ? "CPF é obrigatório" : "CPF inválido: informe os 11 dígitos",
      }, 400);
    }

    if (!pdf && !front && !back && !qr) {
      return json({
        success: false,
        document_type: documentType,
        message: "Envie o CPF junto com um PDF (pdf/pdf_base64) ou as imagens (front_image, back_image, qr_image). A senha é opcional: sem ela, o sistema gera uma de 6 dígitos.",
      }, 400);
    }

    const birthDateIso = normalizeBirthDate(birthDate);
    if (birthDate !== null && birthDate !== undefined && String(birthDate).trim() !== "" && !birthDateIso) {
      return json({
        success: false,
        document_type: documentType,
        message: "Data de nascimento inválida. Use AAAA-MM-DD ou DD/MM/AAAA.",
      }, 400);
    }

    const expiresAt = resolveExpiresAt(expiresAtParam);
    if (!expiresAt) {
      return json({
        success: false,
        document_type: documentType,
        message: "Data de validade inválida. Use o formato ISO, por exemplo 2027-12-31T23:59:59Z.",
      }, 400);
    }

    const chosen = resolvePassword(passwordParam);
    if (!chosen) {
      return json({
        success: false,
        document_type: documentType,
        message: "Senha inválida: use de 1 a 64 caracteres, sem quebras de linha. Deixe em branco para gerar uma senha automática.",
      }, 400);
    }

    // Single round trip: checks the API key and creates/updates the login atomically,
    // so simultaneous requests (even for the same CPF) never collide.
    const { data: saved, error: saveError } = await supabase.rpc("api_upsert_document", {
      p_api_key: apiKey,
      p_doc_type: documentType,
      p_cpf: loginCpf,
      p_password: chosen.password,
      p_force_password: chosen.custom,
      p_full_name: fullName,
      p_expires_at: expiresAt.toISOString(),
      p_clear_front: Boolean(pdf && !front),
      p_clear_back: Boolean(pdf && !back),
      p_clear_qr: Boolean(pdf && !qr),
    });

    if (saveError) {
      console.error("DB error:", saveError);
      return json({ success: false, message: "Erro ao salvar documento", error: saveError.message }, 500);
    }
    const result = saved as { authorized: boolean; id?: string; password?: string; expires_at?: string } | null;
    if (!result?.authorized) {
      return json({ success: false, message: "API key inválida ou inativa" }, 401);
    }
    if (!result.id || !result.password) {
      return json({ success: false, message: "Erro ao salvar documento" }, 500);
    }

    const password = result.password;
    const tableName = documentType === "cnh" ? "cnh_documents" : "rg_documents";
    const storagePrefix = documentType === "cnh" ? `cnh/${loginCpf}` : loginCpf;
    const stamp = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const savedDocId = result.id;

    // Files are stored after the response, all in parallel.
    const fileUploadTask = (async () => {
      try {
        const [frontUrl, backUrl, qrUrl, pdfUrl, photoUrl] = await Promise.all([
          front ? uploadFile(`${storagePrefix}/front_${stamp}.png`, front, "image/png") : "",
          back ? uploadFile(`${storagePrefix}/back_${stamp}.png`, back, "image/png") : "",
          qr ? uploadFile(`${storagePrefix}/qr_${stamp}.png`, qr, "image/png") : "",
          pdf ? uploadFile(`${storagePrefix}/original_${stamp}.pdf`, pdf, "application/pdf") : "",
          photo ? uploadFile(`${storagePrefix}/photo_${stamp}.jpg`, photo, "image/jpeg") : "",
        ]);

        const fileFields: Record<string, string> = {};
        if (frontUrl) fileFields.front_image_url = frontUrl;
        if (backUrl) fileFields.back_image_url = backUrl;
        if (qrUrl) fileFields.qr_code_image_url = qrUrl;
        if (pdfUrl) fileFields.original_pdf_url = pdfUrl;
        if (photoUrl) fileFields.photo_url = photoUrl;

        // Files and the data sent by the caller are saved first, so the login works right away.
        const dataFields: Record<string, string> = {};
        if (birthDateIso) dataFields.birth_date = birthDateIso;
        const mother = cleanText(motherName);
        if (mother) dataFields.mother_name = mother;
        const place = cleanText(birthplace);
        if (place) dataFields.birthplace = place;

        const update = { ...fileFields, ...dataFields };
        if (Object.keys(update).length > 0) {
          const { error } = await supabase.from(tableName).update(update).eq("id", savedDocId);
          if (error) console.error("Background file update error:", error);
        }

        // Whatever the caller did not send is read from the document by AI.
        if (shouldExtractDocument(Deno.env.get("APPRG_DISABLE_AI"), fullName, birthDateIso, mother, place)) {
          try {
            const sources: DocSource[] = [];
            if (pdf) sources.push({ kind: "pdf", mime: "application/pdf", bytes: await payloadBytes(pdf) });
            else for (const img of [front, back]) {
              if (img) sources.push({ kind: "image", mime: "image/png", bytes: await payloadBytes(img) });
            }
            const read = await extractDocumentData(sources);
            const found: Record<string, string> = {};
            if (read) {
              if (!fullName && read.full_name) found.full_name = read.full_name;
              if (!birthDateIso && read.birth_date) found.birth_date = read.birth_date;
              if (!mother && read.mother_name) found.mother_name = read.mother_name;
              if (!place && read.birthplace) found.birthplace = read.birthplace;
            }
            if (Object.keys(found).length > 0) {
              const { error } = await supabase.from(tableName).update(found).eq("id", savedDocId);
              if (error) console.error("AI data update error:", error);
            }
          } catch (aiError) {
            console.error("AI extraction error:", aiError);
          }
        }
      } catch (error) {
        console.error("Background upload error:", error);
      }
    })();
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) EdgeRuntime.waitUntil(fileUploadTask);
    else await fileUploadTask;

    const credentials = {
      cpf: loginCpf,
      login: loginCpf,
      username: loginCpf,
      senha: password,
      password,
      pass: password,
      document_type: documentType,
      documentType,
      tipo: documentType,
      expires_at: result.expires_at ?? expiresAt.toISOString(),
    };

    return json({
      success: true,
      ok: true,
      status: "success",
      message: "Documento criado/atualizado com sucesso",
      ...credentials,
      credentials,
      data: credentials,
      result: credentials,
    });
  } catch (err) {
    console.error("Error in receive-rg:", err);
    return json({ success: false, message: "Erro interno do servidor" }, 500);
  }
});
