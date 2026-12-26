// Checks that the caller is a signed-in owner (admin). Shared by the owner-panel functions.
import { createClient } from "npm:@supabase/supabase-js@2";

export const serviceClient = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/** "ok" when the bearer token belongs to an admin; otherwise the HTTP status to answer with. */
export async function requireAdmin(req: Request): Promise<{ ok: true } | { ok: false; status: 401 | 403 }> {
  const header = req.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return { ok: false, status: 401 };
  const token = header.slice("Bearer ".length).trim();
  const { data: { user }, error } = await serviceClient.auth.getUser(token);
  if (error || !user) return { ok: false, status: 401 };
  const { data: roles } = await serviceClient
    .from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").limit(1);
  if (!roles || roles.length === 0) return { ok: false, status: 403 };
  return { ok: true };
}
