import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { requireAdmin, serviceClient } from "../_shared/admin-auth.ts";
import { publicStorageUrl } from "../_shared/storage-url.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), offset: z.number().int().min(0).max(100000).default(0) }),
  z.object({ action: z.literal("review"), id: z.string().uuid(), status: z.enum(["approved", "rejected"]) }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
]);

const PAGE_SIZE = 60;

// Owner panel: list the face recognitions (with photos), approve or reject them, or delete one.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const auth = await requireAdmin(req);
    if (!auth.ok) return json({ error: auth.status === 401 ? "Unauthorized" : "Forbidden" }, auth.status);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const input = parsed.data;

    if (input.action === "review") {
      const { data, error } = await serviceClient
        .from("face_verifications")
        .update({ status: input.status, reviewed_at: new Date().toISOString() })
        .eq("id", input.id).select("id, status, reviewed_at").maybeSingle();
      if (error) return json({ error: error.message }, 500);
      if (!data) return json({ error: "Not found" }, 404);
      return json({ success: true, item: data });
    }

    // Deleting the record makes rg-login ask for the face again on the next sign-in (no row newer than the login).
    if (input.action === "delete") {
      const { data, error } = await serviceClient
        .from("face_verifications").delete().eq("id", input.id)
        .select("id, photo_path, video_path").maybeSingle();
      if (error) return json({ error: error.message }, 500);
      if (!data) return json({ error: "Not found" }, 404);
      const files = [data.photo_path, data.video_path].filter((f): f is string => !!f);
      let filesRemoved = true;
      if (files.length > 0) {
        const { error: removeError } = await serviceClient.storage.from("rg-images").remove(files);
        if (removeError) { filesRemoved = false; console.error("admin-faces remove files:", removeError.message); }
      }
      return json({ success: true, id: data.id, files_removed: filesRemoved });
    }

    const { data: rows, error, count } = await serviceClient
      .from("face_verifications")
      .select("id, document_type, document_id, cpf, full_name, photo_path, video_path, status, created_at, reviewed_at", { count: "exact" })
      .order("created_at", { ascending: false }).order("id", { ascending: true })
      .range(input.offset, input.offset + PAGE_SIZE - 1);
    if (error) return json({ error: error.message }, 500);

    const list = rows ?? [];
    const paths = list.flatMap((r) => (r.video_path ? [r.photo_path, r.video_path] : [r.photo_path]));
    const urls = new Map<string, string>();
    if (paths.length > 0) {
      const { data: signed } = await serviceClient.storage.from("rg-images").createSignedUrls(paths, 3600);
      for (const s of signed ?? []) if (s.path && s.signedUrl) {
        urls.set(s.path, publicStorageUrl(s.signedUrl, Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_PUBLIC_URL")));
      }
    }

    return json({
      total: count ?? list.length,
      items: list.map(({ photo_path, video_path, ...r }) => ({
        ...r, photo_url: urls.get(photo_path) ?? null, video_url: video_path ? urls.get(video_path) ?? null : null,
      })),
    });
  } catch (err) {
    console.error("admin-faces error:", err);
    return json({ error: "Internal server error" }, 500);
  }
});
