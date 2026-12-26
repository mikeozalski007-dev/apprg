import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

    // How many owners/admins already exist?
    const countAdmins = async () => {
      const { count, error } = await supabase
        .from("user_roles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");
      if (error) throw error;
      return count ?? 0;
    };

    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      try { body = await req.json(); } catch { body = {}; }
    }
    const action = String(body.action ?? "").toLowerCase();

    // ---- Status check: is the first-owner signup still open? ----
    if (req.method === "GET" || action === "status" || !action) {
      if (req.method === "GET" || action === "status") {
        const admins = await countAdmins();
        return json({ success: true, signup_open: admins === 0, admins });
      }
    }

    if (req.method !== "POST" || action !== "signup") {
      return json({ success: false, message: "Ação inválida" }, 400);
    }

    // ---- First-owner signup ----
    const admins = await countAdmins();
    if (admins > 0) {
      return json(
        { success: false, signup_open: false, message: "Cadastro desativado. O dono do sistema já foi registrado." },
        403
      );
    }

    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return json({ success: false, message: "Informe um email válido" }, 400);
    }
    if (password.length < 8) {
      return json({ success: false, message: "A senha deve ter no mínimo 8 caracteres" }, 400);
    }

    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: "owner" },
    });

    if (createError || !created?.user) {
      return json(
        { success: false, message: createError?.message || "Não foi possível criar a conta do dono" },
        400
      );
    }

    const { error: roleError } = await supabase
      .from("user_roles")
      .insert({ user_id: created.user.id, role: "admin" });

    if (roleError) {
      // Roll back the auth user so signup stays open and consistent
      await supabase.auth.admin.deleteUser(created.user.id);
      return json({ success: false, message: "Erro ao conceder permissão de dono" }, 500);
    }

    return json({
      success: true,
      signup_open: false,
      message: "Conta do dono criada com sucesso. O cadastro foi desativado automaticamente.",
      email,
    });
  } catch (err) {
    console.error("admin-signup error:", err);
    return json({ success: false, message: "Erro interno do servidor" }, 500);
  }
});
