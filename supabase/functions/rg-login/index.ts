import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { signFaceToken } from "../_shared/face-token.ts";
import {
  CROP_COLUMNS_NAMED, chooseLoginDocument, cropsByType, fullDocument, pendingDocument, releasedDocuments, type DocType,
} from "../_shared/document-payload.ts";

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

    // One login (CPF + password) can open an RG and a CNH Náutica: the password is the same for both,
    // and the one generated last is opened. Both lookups run at the same time.
    const [rgResult, cnhResult] = await Promise.all([
      supabase.from("rg_documents").select("*").eq("cpf", cpf).eq("password", password).maybeSingle(),
      supabase.from("cnh_documents").select("*").eq("cpf", cpf).eq("password", password).maybeSingle(),
    ]);
    const candidates = [
      ...(rgResult.data ? [{ docType: "rg" as DocType, row: rgResult.data }] : []),
      ...(cnhResult.data ? [{ docType: "cnh" as DocType, row: cnhResult.data }] : []),
    ];

    if (candidates.length === 0) {
      await supabase.rpc("record_login_attempt", {
        p_identifier: cpf, p_type: "user", p_ip: clientIp, p_success: false,
      });
      return new Response(
        JSON.stringify({ success: false, message: "CPF ou senha inválidos" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const choice = chooseLoginDocument(candidates);
    if (!choice.opened) {
      return new Response(
        JSON.stringify({ success: false, message: "Seu documento expirou. Entre em contato para renovação." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const docType = choice.opened.docType;
    const doc = choice.opened.row;

    await supabase.rpc("record_login_attempt", {
      p_identifier: cpf, p_type: "user", p_ip: clientIp, p_success: true,
    });

    // Crop settings of both document types and the latest face recognition of this generated login, read at the same time.
    const [cropRes, faceRes] = await Promise.all([
      supabase.from("crop_settings").select(CROP_COLUMNS_NAMED).in("name", ["default", "cnh"]),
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
    const crops = cropsByType(cropRes.data);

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
        // Until the face is confirmed only the basics leave the server; face-verify releases the rest.
        document: faceRequired ? pendingDocument(doc, docType) : fullDocument(doc, docType),
        crop_settings: faceRequired ? null : (crops[docType] ?? null),
        documents: faceRequired ? null : releasedDocuments(choice.valid),
        crops: faceRequired ? null : crops,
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
