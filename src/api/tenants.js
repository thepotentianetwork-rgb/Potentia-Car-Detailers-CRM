import { supabase } from "../lib/supabaseClient.js";

// The tenants table is no longer readable by anonymous visitors or customers.
// Everyone gets the public columns (name, hours, tagline, ...) from the
// get_public_tenant* functions; owners/staff of that business and Potentia
// admins additionally read the full row (expense categories, payment methods)
// directly, which row-level security allows only for them.
async function publicTenant(rpcName, args) {
  const { data, error } = await supabase.rpc(rpcName, args);
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("Business not found");
  return row;
}

async function fullTenantIfAllowed(column, value, fallback) {
  const { data: { session } = {} } = (await supabase.auth.getSession()) || {};
  if (!session) return fallback;
  const { data, error } = await supabase.from("tenants").select("*").eq(column, value).maybeSingle();
  if (error || !data) return fallback;
  return data;
}

export async function fetchTenantBySlug(slug) {
  const pub = await publicTenant("get_public_tenant", { p_slug: slug });
  return fullTenantIfAllowed("slug", slug, pub);
}

export async function fetchTenantById(id) {
  const pub = await publicTenant("get_public_tenant_by_id", { p_id: id });
  return fullTenantIfAllowed("id", id, pub);
}

// Potentia admin dashboard only: RLS returns nothing to anyone else.
export async function fetchAllTenants() {
  const { data, error } = await supabase.from("tenants").select("*").order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}
