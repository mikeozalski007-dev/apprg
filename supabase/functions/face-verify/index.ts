import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { serviceClient } from "../_shared/admin-auth.ts";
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
      .from(table).select("id, cpf, full_name, login_generated_at").eq("id", data.docId).maybeSingle();
    if (!doc) return json({ success: false, expired: true, message: "Documento não encontrado." }, 404);

    // Already confirmed for this generated login: answer ok without saving a second photo.
    const { data: existing } = await serviceClient
      .from("face_verifications").select("id")
      .eq("document_type", data.docType).eq("document_id", doc.id)
      .gte("created_at", doc.login_generated_at).limit(1);
    if (existing && existing.length > 0) return json({ success: true });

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

    return json({ success: true });
  } catch (err) {
    console.error("face-verify error:", err);
    return json({ success: false, message: "Erro interno do servidor" }, 500);
  }
});
