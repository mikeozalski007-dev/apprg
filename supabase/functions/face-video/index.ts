import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { serviceClient } from "../_shared/admin-auth.ts";
import { verifyFaceToken } from "../_shared/face-token.ts";
import { MAX_FACE_VIDEO_BYTES, videoKind } from "../_shared/face-video.ts";

const headers = { ...corsHeaders, "Access-Control-Allow-Headers": `${corsHeaders["Access-Control-Allow-Headers"] ?? ""}, x-face-token`, "Content-Type": "application/json" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

// Receives the recording of the face recognition right after it was confirmed (raw video body, token in x-face-token).
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, message: "Método não permitido" }, 405);

  try {
    const data = await verifyFaceToken(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, req.headers.get("x-face-token"));
    if (!data) return json({ success: false, message: "Sessão expirada" }, 401);

    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_FACE_VIDEO_BYTES) return json({ success: false, message: "Gravação grande demais" }, 413);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_FACE_VIDEO_BYTES) return json({ success: false, message: "Gravação inválida" }, 400);
    const kind = videoKind(bytes);
    if (!kind) return json({ success: false, message: "Gravação inválida" }, 400);

    const table = data.docType === "cnh" ? "cnh_documents" : "rg_documents";
    const { data: doc } = await serviceClient.from(table).select("id, login_generated_at").eq("id", data.docId).maybeSingle();
    if (!doc) return json({ success: false, message: "Documento não encontrado" }, 404);

    // The recording belongs to the recognition of this generated login, and is kept only once.
    const { data: rows } = await serviceClient
      .from("face_verifications").select("id, video_path")
      .eq("document_type", data.docType).eq("document_id", doc.id)
      .gte("created_at", doc.login_generated_at)
      .order("created_at", { ascending: false }).limit(1);
    const row = rows?.[0];
    if (!row) return json({ success: false, message: "Reconhecimento não encontrado" }, 404);
    if (row.video_path) return json({ success: true, already: true });

    const path = `faces/${data.docType}/${doc.id}/${Date.now()}.${kind.ext}`;
    const { error: uploadError } = await serviceClient.storage
      .from("rg-images").upload(path, bytes, { contentType: kind.mime, upsert: false });
    if (uploadError) {
      console.error("face-video upload:", uploadError.message);
      return json({ success: false, message: "Não foi possível salvar a gravação" }, 500);
    }
    const { data: updated, error: updateError } = await serviceClient
      .from("face_verifications").update({ video_path: path })
      .eq("id", row.id).is("video_path", null).select("id").maybeSingle();
    if (updateError || !updated) {
      await serviceClient.storage.from("rg-images").remove([path]);
      if (updateError) console.error("face-video update:", updateError.message);
      return json({ success: !updateError, already: !updateError });
    }
    return json({ success: true });
  } catch (err) {
    console.error("face-video error:", err);
    return json({ success: false, message: "Erro interno do servidor" }, 500);
  }
});
