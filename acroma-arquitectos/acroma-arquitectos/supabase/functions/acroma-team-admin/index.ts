import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sesión no válida." }, 401);

    const caller = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data: authData, error: authError } = await caller.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "No autorizado." }, 401);
    const { data: allowed, error: permissionError } = await caller.rpc("has_permission", { permission_code: "users.manage" });
    if (permissionError || allowed !== true) return json({ error: "No tienes permiso para administrar el equipo." }, 403);

    const admin = createClient(url, service, { auth: { persistSession: false } });
    const body = await req.json();
    const action = String(body.action || "");
    const actor = authData.user.id;
    const audit = async (event: string, target: string | null, details: Record<string, unknown> = {}) => {
      await admin.from("hub_team_activity").insert({ actor_user_id: actor, target_user_id: target, action: event, details });
    };

    if (action === "list") {
      const [{ data: roles, error: rolesError }, { data: permissions, error: permissionsError }, { data: assignments, error: assignmentsError }, usersResult] = await Promise.all([
        admin.from("roles").select("id,code,name,description,is_system").order("name"),
        admin.from("permissions").select("id,code,name,module").order("module").order("name"),
        admin.from("user_roles").select("user_id,role_id,assigned_at"),
        admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);
      if (rolesError || permissionsError || assignmentsError || usersResult.error) throw rolesError || permissionsError || assignmentsError || usersResult.error;
      const { data: rolePermissions, error: rpError } = await admin.from("role_permissions").select("role_id,permission_id");
      if (rpError) throw rpError;
      const { data: activity } = await admin.from("hub_team_activity").select("id,action,details,created_at,actor_user_id,target_user_id").order("created_at", { ascending: false }).limit(30);
      return json({ users: usersResult.data.users.map(u => ({ id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, email_confirmed_at: u.email_confirmed_at, banned_until: u.banned_until, user_metadata: u.user_metadata })), roles, permissions, assignments, rolePermissions, activity: activity || [] });
    }

    if (action === "invite") {
      const email = String(body.email || "").trim().toLowerCase();
      const roleId = String(body.role_id || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !roleId) return json({ error: "Correo y rol son obligatorios." }, 400);
      const { data: role, error: roleError } = await admin.from("roles").select("id,code").eq("id", roleId).single();
      if (roleError || !role) return json({ error: "El rol seleccionado no existe." }, 400);
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: body.redirect_to || undefined, data: { full_name: String(body.full_name || "").slice(0, 120) } });
      if (error) throw error;
      const { error: assignError } = await admin.from("user_roles").upsert({ user_id: data.user.id, role_id: roleId, assigned_by: actor }, { onConflict: "user_id,role_id" });
      if (assignError) throw assignError;
      await audit("user.invited", data.user.id, { email, role: role.code });
      return json({ success: true, user_id: data.user.id });
    }

    if (action === "set_role") {
      const userId = String(body.user_id || ""), roleId = String(body.role_id || "");
      if (!userId || !roleId || userId === actor) return json({ error: "No puedes cambiar tu propio rol desde esta pantalla." }, 400);
      const { data: role, error: roleError } = await admin.from("roles").select("id,code").eq("id", roleId).single();
      if (roleError || !role) return json({ error: "Rol no válido." }, 400);
      const { error: deleteError } = await admin.from("user_roles").delete().eq("user_id", userId);
      if (deleteError) throw deleteError;
      const { error: insertError } = await admin.from("user_roles").insert({ user_id: userId, role_id: roleId, assigned_by: actor });
      if (insertError) throw insertError;
      await audit("user.role_changed", userId, { role: role.code });
      return json({ success: true });
    }

    if (action === "create_role") {
      const name = String(body.name || "").trim().slice(0, 60);
      const description = String(body.description || "").trim().slice(0, 240);
      const code = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
      if (name.length < 3 || !code) return json({ error: "El nombre del rol debe tener al menos 3 caracteres." }, 400);
      const { data, error } = await admin.from("roles").insert({ name, code, description, is_system: false }).select("id").single();
      if (error) throw error;
      await audit("role.created", null, { name, code });
      return json({ success: true, role_id: data.id });
    }

    if (action === "save_role_permissions") {
      const roleId = String(body.role_id || "");
      const permissionIds = Array.isArray(body.permission_ids) ? [...new Set(body.permission_ids.map(String))] : [];
      const { data: role, error: roleError } = await admin.from("roles").select("id,code").eq("id", roleId).single();
      if (roleError || !role) return json({ error: "Rol no válido." }, 400);
      if (role.code === "admin") return json({ error: "El rol Administrador conserva todos los permisos." }, 400);
      const { error: deleteError } = await admin.from("role_permissions").delete().eq("role_id", roleId);
      if (deleteError) throw deleteError;
      if (permissionIds.length) {
        const { error: insertError } = await admin.from("role_permissions").insert(permissionIds.map(permission_id => ({ role_id: roleId, permission_id })));
        if (insertError) throw insertError;
      }
      await audit("role.permissions_updated", null, { role: role.code, permission_count: permissionIds.length });
      return json({ success: true });
    }

    if (action === "set_user_status") {
      const userId = String(body.user_id || ""), disabled = body.disabled === true;
      if (!userId || userId === actor) return json({ error: "No puedes suspender tu propia cuenta." }, 400);
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: disabled ? "876000h" : "none" });
      if (error) throw error;
      await audit(disabled ? "user.suspended" : "user.reactivated", userId);
      return json({ success: true });
    }

    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    console.error("acroma-team-admin:", error);
    return json({ error: error instanceof Error ? error.message : "Error interno." }, 500);
  }
});