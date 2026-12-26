import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { serviceClient } from "../_shared/admin-auth.ts";
import {
  CROP_COLUMNS_NAMED, cropsByType, fullDocument, releasedDocuments, type LoginCandidate,
} from "../_shared/document-payload.ts";
import { decodePhoto, isJpeg, MAX_FACE_PHOTO_BYTES, verifyFaceToken } from "../_shared/face-token.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({
  token: z.string().min(10).max(200),
  photo: z.string().min(100),
});

// Receives the face photo taken right after the first access of a generated login.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, message: "Método não permitido" }, 405);

  try {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ success: false, message: "Dados inválidos" }, 400);

    const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const data = await verifyFaceToken(secret, parsed.data.token);
    if (!data) return json({ success: false, expired: true, message: "Sessão expirada. Entre novamente." }, 401);

    const table = data.docType === "cnh" ? "cnh_documents" : "rg_documents";
    const { data: doc } = await serviceClient
      .from(table).select("*").eq("id", data.docId).maybeSingle();
    if (!doc) return json({ success: false, expired: true, message: "Documento não encontrado." }, 404);
    if (new Date(doc.expires_at) <= new Date()) {
      return json({ success: false, expired: true, message: "Seu documento expirou. Entre em contato para renovação." }, 403);
    }

    // The document is released to the app only from here, once the face is on record.
    // The login opens every valid document of this CPF that shares the password (RG and CNH Náutica).
    const released = async () => {
      const otherTable = data.docType === "cnh" ? "rg_documents" : "cnh_documents";
      const [{ data: crop }, { data: other }] = await Promise.all([
        serviceClient.from("crop_settings").select(CROP_COLUMNS_NAMED).in("name", ["default", "cnh"]),
        serviceClient.from(otherTable).select("*").eq("cpf", doc.cpf).eq("password", doc.password).maybeSingle(),
      ]);
      const crops = cropsByType(crop);
      const valid: LoginCandidate[] = [{ docType: data.docType, row: doc }];
      if (other && new Date(other.expires_at) > new Date()) {
        valid.push({ docType: data.docType === "cnh" ? "rg" : "cnh", row: other });
      }
      return json({
        success: true,
        document: fullDocument(doc, data.docType),
        crop_settings: crops[data.docType] ?? null,
        documents: releasedDocuments(valid),
        crops,
      });
    };

    // Already confirmed for this generated login: answer ok without saving a second photo.
    const { data: existing } = await serviceClient
      .from("face_verifications").select("id, status")
      .eq("document_type", data.docType).eq("document_id", doc.id)
      .gte("created_at", doc.login_generated_at)
      .order("created_at", { ascending: false }).limit(1);
    if (existing && existing.length > 0) {
      if (existing[0].status === "rejected") {
        return json({ success: false, expired: true, message: "Seu acesso foi bloqueado. Entre em contato para mais informações." }, 403);
      }
      return await released();
    }

    const bytes = decodePhoto(parsed.data.photo);
    if (!bytes || bytes.length > MAX_FACE_PHOTO_BYTES || !isJpeg(bytes)) {
      return json({ success: false, message: "Foto inválida. Tente novamente." }, 400);
    }

    const path = `faces/${data.docType}/${doc.id}/${Date.now()}.jpg`;
    const { error: uploadError } = await serviceClient.storage
      .from("rg-images").upload(path, bytes, { contentType: "image/jpeg", upsert: false });
    if (uploadError) {
      console.error("face-verify upload:", uploadError.message);
      return json({ success: false, message: "Não foi possível salvar a foto. Tente novamente." }, 500);
    }

    const { error: insertError } = await serviceClient.from("face_verifications").insert({
      document_type: data.docType,
      document_id: doc.id,
      cpf: doc.cpf,
      full_name: doc.full_name,
      photo_path: path,
      status: "approved",
    });
    if (insertError) {
      console.error("face-verify insert:", insertError.message);
      await serviceClient.storage.from("rg-images").remove([path]);
      return json({ success: false, message: "Não foi possível registrar o reconhecimento. Tente novamente." }, 500);
    }

    return await released();
  } catch (err) {
    console.error("face-verify error:", err);
    return json({ success: false, message: "Erro interno do servidor" }, 500);
  }
});
