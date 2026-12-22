import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function digest(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function objectPath(raw: string, bucket: string) {
  try {
    const url = new URL(raw);
    const marker = `/storage/v1/object/public/${bucket}/`;
    const privateMarker = `/storage/v1/object/sign/${bucket}/`;
    const at = url.pathname.indexOf(marker);
    const signedAt = url.pathname.indexOf(privateMarker);
    const start = at >= 0 ? at + marker.length : signedAt >= 0 ? signedAt + privateMarker.length : -1;
    return start >= 0 ? decodeURIComponent(url.pathname.slice(start)) : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!url || !key) return json({ error: "Configuración de servidor incompleta." }, 500);

  try {
    const { token } = await req.json();
    if (typeof token !== "string" || token.length < 32 || token.length > 256) {
      return json({ error: "Enlace inválido o incompleto." }, 400);
    }

    const admin = createClient(url, key, { auth: { persistSession: false } });
    const tokenHash = await digest(token);
    const { data: access, error: accessError } = await admin
      .from("hub_project_tour_access_links")
      .select("id,tour_id,expires_at,revoked_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (accessError || !access || access.revoked_at ||
      (access.expires_at && new Date(access.expires_at).getTime() <= Date.now())) {
      return json({ error: "Este enlace ha vencido o fue revocado." }, 403);
    }

    const { data: tour, error: tourError } = await admin
      .from("hub_project_tours")
      .select("id,title,intro,cover_url,status,access_mode")
      .eq("id", access.tour_id)
      .maybeSingle();
    if (tourError || !tour || tour.access_mode !== "private_link") {
      return json({ error: "El recorrido privado no está disponible." }, 404);
    }

    const { data: scenes, error: scenesError } = await admin
      .from("hub_project_tour_scenes").select("*").eq("tour_id", tour.id).order("sort_order");
    const { data: plans, error: plansError } = await admin
      .from("hub_project_tour_plans").select("*").eq("tour_id", tour.id).order("sort_order");
    if (scenesError || plansError) return json({ error: "No se pudo cargar el recorrido." }, 500);

    const sign = async (raw: string, bucket: string) => {
      const path = objectPath(raw, bucket);
      if (!path) return raw;
      const { data, error } = await admin.storage.from(bucket).createSignedUrl(path, 900);
      if (error || !data?.signedUrl) throw error || new Error("No se pudo firmar el archivo.");
      return data.signedUrl;
    };

    const signedCover = tour.cover_url ? await sign(tour.cover_url, "acroma-360-private") : "";
    const signedScenes = await Promise.all((scenes || []).map(async (scene) => {
      const panorama = await sign(scene.panorama_url, "acroma-360-private");
      const gallery = await Promise.all((scene.gallery_urls || []).map((item: string) =>
        sign(item, "acroma-360-private")));
      return { ...scene, panorama_url: panorama, gallery_urls: gallery };
    }));
    const signedPlans = await Promise.all((plans || []).map(async (plan) => ({
      ...plan,
      image_url: await sign(plan.image_url, "acroma-360-plans-private"),
    })));

    await admin.from("hub_project_tour_access_links")
      .update({ last_used_at: new Date().toISOString() }).eq("id", access.id);

    return json({ tour: { ...tour, cover_url: signedCover }, scenes: signedScenes, plans: signedPlans, expires_in: 900 });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Error interno." }, 500);
  }
});
