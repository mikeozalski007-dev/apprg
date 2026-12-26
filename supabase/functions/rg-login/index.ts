import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { signFaceToken } from "../_shared/face-token.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let body: Record<string, unknown> = {};
    try { body = (await req.json()) ?? {}; } catch { body = {}; }
    const cpf = String(body.cpf ?? "").replace(/\D/g, "");
    const password = typeof body.password === "string" || typeof body.password === "number" ? String(body.password).trim() : "";

    if (!cpf || !password || cpf.length > 14 || password.length > 64) {
      return new Response(
        JSON.stringify({ success: false, message: "CPF e senha são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

    const { data: allowed } = await supabase.rpc("check_rate_limit", {
      p_identifier: cpf,
      p_max_attempts: 10,
      p_window_minutes: 5,
    });

    if (allowed === false) {
      return new Response(
        JSON.stringify({ success: false, message: "Muitas tentativas para este CPF. Aguarde 5 minutos." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // RG has priority; the password is what differentiates the two when the
    // same CPF exists in both tables. Both lookups run at the same time.
    const [rgResult, cnhResult] = await Promise.all([
      supabase.from("rg_documents").select("*").eq("cpf", cpf).eq("password", password).maybeSingle(),
      supabase.from("cnh_documents").select("*").eq("cpf", cpf).eq("password", password).maybeSingle(),
    ]);
    const docType: "rg" | "cnh" = rgResult.data ? "rg" : "cnh";
    const doc = rgResult.data ?? cnhResult.data;
    const error = doc ? null : (rgResult.error ?? cnhResult.error);

    if (!doc || error) {
      // Check if CPF exists in either table to give a more accurate message? No — for security, keep generic.
      await supabase.rpc("record_login_attempt", {
        p_identifier: cpf, p_type: "user", p_ip: clientIp, p_success: false,
      });
      return new Response(
        JSON.stringify({ success: false, message: "CPF ou senha inválidos" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (new Date(doc.expires_at) <= new Date()) {
      return new Response(
        JSON.stringify({ success: false, message: "Seu documento expirou. Entre em contato para renovação." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    await supabase.rpc("record_login_attempt", {
      p_identifier: cpf, p_type: "user", p_ip: clientIp, p_success: true,
    });

    // Crop settings and the latest face recognition of this generated login, read at the same time.
    const cropName = docType === "cnh" ? "cnh" : "default";
    const [cropRes, faceRes] = await Promise.all([
      supabase
        .from("crop_settings")
        .select("front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height")
        .eq("name", cropName)
        .maybeSingle(),
      supabase
        .from("face_verifications")
        .select("status")
        .eq("document_type", docType)
        .eq("document_id", doc.id)
        .gte("created_at", doc.login_generated_at)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const cropSettings = cropRes.data;

    if (faceRes.data?.status === "rejected") {
      return new Response(
        JSON.stringify({ success: false, message: "Seu acesso foi bloqueado. Entre em contato para mais informações." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // First access after the login was generated: the face must be confirmed.
    const faceRequired = !faceRes.data;
    const faceToken = faceRequired
      ? await signFaceToken(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, docType, doc.id)
      : null;

    return new Response(
      JSON.stringify({
        success: true,
        document: {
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
        },
        crop_settings: cropSettings || null,
        face_required: faceRequired,
        face_token: faceToken,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("rg-login error:", err);
    return new Response(
      JSON.stringify({ success: false, message: "Erro interno do servidor" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
