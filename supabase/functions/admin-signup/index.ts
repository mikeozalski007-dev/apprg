import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { registerOwner } from "./logic.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// How many owners already exist?
async function countOwners(): Promise<number> {
  const { count, error } = await supabase
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  if (error) throw error;
  return count ?? 0;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      try {
        const parsed = await req.json();
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
      } catch { body = {}; }
    }
    const action = String(body.action ?? "").toLowerCase();

    // ---- Status check: is the first-owner signup still open? ----
    if (req.method === "GET" || action === "status") {
      const owners = await countOwners();
      return json({ success: true, signup_open: owners === 0 });
    }

    if (req.method !== "POST" || action !== "signup") {
      return json({ success: false, message: "Ação inválida" }, 400);
    }

    // ---- First-owner signup (no email confirmation) ----
    const result = await registerOwner(
      {
        countOwners,
        createUser: async (email, password) => {
          const { data, error } = await supabase.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
          });
          return { id: data?.user?.id, error: error?.message };
        },
        grantOwner: async (userId) => {
          const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: "admin" });
          if (!error) return { ok: true };
          console.error("grant owner error:", error);
          // 23505 = the single-owner rule in the database rejected a second owner
          return { ok: false, conflict: error.code === "23505" };
        },
        deleteUser: async (userId) => {
          const { error } = await supabase.auth.admin.deleteUser(userId);
          if (error) console.error("rollback delete error:", error);
        },
      },
      { email: body.email, password: body.password },
    );

    return json(result.body, result.status);
  } catch (err) {
    console.error("admin-signup error:", err);
    return json({ success: false, message: "Erro interno do servidor" }, 500);
  }
});
