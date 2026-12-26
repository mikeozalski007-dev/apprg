import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

declare const EdgeRuntime: { waitUntil?: (promise: Promise<unknown>) => void } | undefined;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-key, x-requested-with",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function generatePassword(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

type DocType = "rg" | "cnh";

function parseDocType(value: unknown): DocType | null {
  const v = String(value ?? "").toLowerCase().trim();
  if (["cnh", "cnh_nautica", "cnh-nautica", "cnh nautica", "cnh náutica", "nautica", "náutica"].includes(v)) return "cnh";
  if (["rg", "rg_digital", "rg-digital", "rg digital"].includes(v)) return "rg";
  return null;
}

function normalizeDocType(value: unknown, fallback: DocType = "rg"): DocType {
  return parseDocType(value) ?? fallback;
}

function getDocTypeFromRequest(req: Request): DocType | null {
  const headerType = parseDocType(req.headers.get("x-document-type") ?? req.headers.get("x-doc-type"));
  if (headerType) return headerType;

  const url = new URL(req.url);
  const queryType = parseDocType(
    url.searchParams.get("document_type") ?? url.searchParams.get("documentType") ?? url.searchParams.get("tipo") ?? url.searchParams.get("type")
  );
  if (queryType) return queryType;

  const path = url.pathname.toLowerCase();
  if (path.includes("/cnh") || path.includes("receive-cnh")) return "cnh";
  if (path.includes("/rg")) return "rg";
  return null;
}

async function parseRequest(req: Request): Promise<{
  cpf: string | null;
  fullName: string | null;
  pdfFile: File | null;
  frontImage: File | null;
  backImage: File | null;
  qrImage: File | null;
  expiresAtParam: string | null;
  pdfBase64: string | null;
  frontBase64: string | null;
  backBase64: string | null;
  qrBase64: string | null;
  documentType: DocType;
}> {
  const contentType = req.headers.get("content-type") || "";
  const requestDocType = getDocTypeFromRequest(req) ?? "rg";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    return {
      cpf: (formData.get("cpf") ?? formData.get("login") ?? formData.get("username")) as string | null,
      fullName: (formData.get("full_name") ?? formData.get("fullName") ?? formData.get("nome")) as string | null,
      pdfFile: (formData.get("pdf") ?? formData.get("file") ?? formData.get("document")) as File | null,
      frontImage: (formData.get("front_image") ?? formData.get("frontImage")) as File | null,
      backImage: (formData.get("back_image") ?? formData.get("backImage")) as File | null,
      qrImage: (formData.get("qr_image") ?? formData.get("qrImage")) as File | null,
      expiresAtParam: (formData.get("expires_at") ?? formData.get("expiresAt")) as string | null,
      pdfBase64: null, frontBase64: null, backBase64: null, qrBase64: null,
      documentType: normalizeDocType(
        formData.get("document_type") ?? formData.get("documentType") ?? formData.get("tipo") ?? formData.get("type"),
        requestDocType
      ),
    };
  }

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { body = {}; }

  return {
    cpf: (body.cpf as string) || (body.login as string) || (body.username as string) || null,
    fullName: (body.full_name as string) || (body.fullName as string) || (body.nome as string) || null,
    pdfFile: null, frontImage: null, backImage: null, qrImage: null,
    expiresAtParam: (body.expires_at as string) || (body.expiresAt as string) || null,
    pdfBase64: (body.pdf_base64 as string) || (body.pdfBase64 as string) || (body.pdf as string) || null,
    frontBase64: (body.front_image_base64 as string) || (body.frontImageBase64 as string) || (body.front_image as string) || (body.frontImage as string) || null,
    backBase64: (body.back_image_base64 as string) || (body.backImageBase64 as string) || (body.back_image as string) || (body.backImage as string) || null,
    qrBase64: (body.qr_image_base64 as string) || (body.qrImageBase64 as string) || (body.qr_image as string) || (body.qrImage as string) || null,
    documentType: normalizeDocType(body.document_type ?? body.documentType ?? body.tipo ?? body.type, requestDocType),
  };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const authHeader = req.headers.get("authorization") || "";
    const apiKey =
      req.headers.get("x-api-key") ||
      req.headers.get("api-key") ||
      req.headers.get("apikey") ||
      authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!apiKey) {
      return new Response(
        JSON.stringify({ success: false, message: "API key é obrigatória. Envie no header x-api-key." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: keyData } = await supabase
      .from("api_keys").select("id").eq("api_key", apiKey).eq("is_active", true).maybeSingle();

    if (!keyData) {
      return new Response(
        JSON.stringify({ success: false, message: "API key inválida ou inativa" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const parsed = await parseRequest(req);
    const { cpf, fullName, pdfFile, frontImage, backImage, qrImage, expiresAtParam, pdfBase64, frontBase64, backBase64, qrBase64, documentType } = parsed;
    const loginCpf = (cpf || "").replace(/\D/g, "");
    console.log("receive-rg request", JSON.stringify({ documentType, cpf_suffix: loginCpf.slice(-4), has_pdf: Boolean(pdfFile || pdfBase64), has_images: Boolean(frontImage || backImage || qrImage || frontBase64 || backBase64 || qrBase64) }));

    if (!loginCpf) {
      return new Response(
        JSON.stringify({ success: false, message: "CPF é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const hasFiles = frontImage || backImage || qrImage || pdfFile;
    const hasBase64 = frontBase64 || backBase64 || qrBase64 || pdfBase64;

    if (!hasFiles && !hasBase64) {
      return new Response(
        JSON.stringify({ success: false, document_type: documentType, message: "Envie o CPF junto com um PDF (pdf/pdf_base64) ou as imagens (front_image, back_image, qr_image). A senha é gerada automaticamente pelo sistema." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const tableName = documentType === "cnh" ? "cnh_documents" : "rg_documents";
    const storagePrefix = documentType === "cnh" ? `cnh/${loginCpf}` : loginCpf;

    const password = generatePassword();
    const expiresAt = expiresAtParam ? new Date(expiresAtParam) : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    const timestamp = Date.now();
    let frontUrl = "", backUrl = "", qrUrl = "", pdfUrl = "";

    // Storage bucket is private: we persist long-lived signed URLs so the app
    // and the admin panel can render/download the files directly.
    const SIGNED_URL_TTL = 60 * 60 * 24 * 365 * 10; // 10 years

    async function uploadFile(path: string, data: File | Uint8Array, contentType: string): Promise<string> {
      const { data: uploadData, error } = await supabase.storage.from("rg-images")
        .upload(path, data, { contentType, upsert: true });
      if (error) { console.error("Upload error:", error); return ""; }
      if (uploadData) {
        const { data: signed, error: signError } = await supabase.storage
          .from("rg-images").createSignedUrl(uploadData.path, SIGNED_URL_TTL);
        if (signError) { console.error("Sign error:", signError); return ""; }
        return signed?.signedUrl || "";
      }
      return "";
    }


    const { data: existingDoc } = await supabase
      .from(tableName).select("id").eq("cpf", loginCpf).maybeSingle();

    let docResult;
    if (existingDoc) {
      const updateData: Record<string, unknown> = {
        full_name: fullName || undefined,
        expires_at: expiresAt.toISOString(),
        password,
      };

      const hasIncomingFront = Boolean(frontImage || frontBase64);
      const hasIncomingBack = Boolean(backImage || backBase64);
      const hasIncomingQr = Boolean(qrImage || qrBase64);
      const hasIncomingPdf = Boolean(pdfFile || pdfBase64 || pdfUrl);

      if (hasIncomingPdf && !hasIncomingFront) updateData.front_image_url = null;
      if (hasIncomingPdf && !hasIncomingBack) updateData.back_image_url = null;
      if (hasIncomingPdf && !hasIncomingQr) updateData.qr_code_image_url = null;

      const { data, error } = await supabase.from(tableName)
        .update(updateData).eq("cpf", loginCpf).select().single();
      docResult = { data, error };
    } else {
      const { data, error } = await supabase.from(tableName)
        .insert({
          cpf: loginCpf, password,
          full_name: fullName || null,
          front_image_url: null,
          back_image_url: null,
          qr_code_image_url: null,
          original_pdf_url: null,
          expires_at: expiresAt.toISOString(),
        }).select().single();
      docResult = { data, error };
    }

    if (docResult.error) {
      console.error("DB error:", docResult.error);
      return new Response(
        JSON.stringify({ success: false, message: "Erro ao salvar documento", error: docResult.error.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const savedDocId = docResult.data?.id;
    const fileUploadTask = (async () => {
      try {
        if (!savedDocId) return;

        if (frontImage) frontUrl = await uploadFile(`${storagePrefix}/front_${timestamp}.png`, frontImage, frontImage.type || "image/png");
        if (backImage) backUrl = await uploadFile(`${storagePrefix}/back_${timestamp}.png`, backImage, backImage.type || "image/png");
        if (qrImage) qrUrl = await uploadFile(`${storagePrefix}/qr_${timestamp}.png`, qrImage, qrImage.type || "image/png");
        if (pdfFile) pdfUrl = await uploadFile(`${storagePrefix}/original_${timestamp}.pdf`, pdfFile, pdfFile.type || "application/pdf");

        if (frontBase64 && !frontUrl) frontUrl = await uploadFile(`${storagePrefix}/front_${timestamp}.png`, base64ToUint8Array(frontBase64), "image/png");
        if (backBase64 && !backUrl) backUrl = await uploadFile(`${storagePrefix}/back_${timestamp}.png`, base64ToUint8Array(backBase64), "image/png");
        if (qrBase64 && !qrUrl) qrUrl = await uploadFile(`${storagePrefix}/qr_${timestamp}.png`, base64ToUint8Array(qrBase64), "image/png");
        if (pdfBase64 && !pdfUrl) pdfUrl = await uploadFile(`${storagePrefix}/original_${timestamp}.pdf`, base64ToUint8Array(pdfBase64), "application/pdf");

        const fileFields: Record<string, string> = {};
        if (frontUrl) fileFields.front_image_url = frontUrl;
        if (backUrl) fileFields.back_image_url = backUrl;
        if (qrUrl) fileFields.qr_code_image_url = qrUrl;
        if (pdfUrl) fileFields.original_pdf_url = pdfUrl;

        if (Object.keys(fileFields).length > 0) {
          const { error } = await supabase.from(tableName).update(fileFields).eq("id", savedDocId);
          if (error) console.error("Background file update error:", error);
        }
      } catch (error) {
        console.error("Background upload error:", error);
      }
    })();
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) EdgeRuntime.waitUntil(fileUploadTask);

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
      expires_at: expiresAt.toISOString(),
    };

    return new Response(
      JSON.stringify({
        success: true,
        ok: true,
        status: "success",
        message: "Documento criado/atualizado com sucesso",
        ...credentials,
        credentials,
        data: credentials,
        result: credentials,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Error in receive-rg:", err);
    return new Response(
      JSON.stringify({ success: false, message: "Erro interno do servidor", error: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
