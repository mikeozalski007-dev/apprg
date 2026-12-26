import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { cpf, password } = await req.json();

    if (!cpf || !password) {
      return new Response(
        JSON.stringify({ success: false, message: "CPF e senha são obrigatórios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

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

    // Try RG first, then CNH. The password is what differentiates between them
    // when the same CPF exists in both tables.
    let docType: "rg" | "cnh" = "rg";
    let { data: doc, error } = await supabase
      .from("rg_documents").select("*")
      .eq("cpf", cpf).eq("password", password).maybeSingle();

    if (!doc) {
      const cnhResult = await supabase
        .from("cnh_documents").select("*")
        .eq("cpf", cpf).eq("password", password).maybeSingle();
      if (cnhResult.data) {
        doc = cnhResult.data;
        error = null;
        docType = "cnh";
      }
    }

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

    // Fetch crop settings matching the document type
    const cropName = docType === "cnh" ? "cnh" : "default";
    const { data: cropSettings } = await supabase
      .from("crop_settings")
      .select("front_x, front_y, front_width, front_height, back_x, back_y, back_width, back_height, qr_x, qr_y, qr_width, qr_height")
      .eq("name", cropName)
      .maybeSingle();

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
          expires_at: doc.expires_at,
          updated_at: doc.updated_at,
          document_type: docType,
        },
        crop_settings: cropSettings || null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, message: "Erro interno do servidor" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
