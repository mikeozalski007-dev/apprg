import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const token = authHeader.slice("Bearer ".length).trim();
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: roles } = await supabase
      .from("user_roles").select("role")
      .eq("user_id", user.id).eq("role", "admin");

    if (!roles || roles.length === 0) {
      return new Response(JSON.stringify({ error: "Forbidden" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const cols = "id, cpf, full_name, password, original_pdf_url, expires_at, created_at";
    // The data API returns at most 1,000 rows per request: read every page.
    const fetchAll = async (table: "rg_documents" | "cnh_documents") => {
      const pageSize = 1000;
      const rows: Record<string, unknown>[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase.from(table).select(cols)
          .order("created_at", { ascending: false }).order("id", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) return { data: null, error };
        rows.push(...(data ?? []));
        if (!data || data.length < pageSize) break;
      }
      return { data: rows, error: null };
    };
    const [rgRes, cnhRes] = await Promise.all([fetchAll("rg_documents"), fetchAll("cnh_documents")]);

    if (rgRes.error || cnhRes.error) {
      return new Response(
        JSON.stringify({ error: rgRes.error?.message || cnhRes.error?.message || "Erro" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const rgDocs = (rgRes.data || []).map((d) => ({ ...d, document_type: "rg" as const }));
    const cnhDocs = (cnhRes.data || []).map((d) => ({ ...d, document_type: "cnh" as const }));
    const documents = [...rgDocs, ...cnhDocs].sort((a, b) =>
      new Date(String(b.created_at)).getTime() - new Date(String(a.created_at)).getTime()
    );

    return new Response(
      JSON.stringify({ documents, rg_documents: rgDocs, cnh_documents: cnhDocs }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
