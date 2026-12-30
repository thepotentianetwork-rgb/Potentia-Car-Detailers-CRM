import { supabase } from "../lib/supabaseClient.js";
import { requireTenantId } from "./tenantScope.js";

export async function fetchPublicBlockedDays(tenantId) {
  const { data, error } = await supabase.rpc("get_public_blocked_days", { p_tenant_id: requireTenantId(tenantId) });
  if (error) throw error;
  return data || [];
}

export async function fetchBlockedDays(tenantId) {
  const { data, error } = await supabase
    .from("blocked_days")
    .select("id,tenant_id,blocked_date,weekday,note,created_at")
    .eq("tenant_id", requireTenantId(tenantId))
    .order("blocked_date", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function blockDay(tenantId, { date = null, weekday = null, note = "" }) {
  const row = {
    tenant_id: requireTenantId(tenantId),
    blocked_date: date || null,
    weekday: date ? null : weekday,
    note: note.trim() || null,
  };
  const { data, error } = await supabase.from("blocked_days").insert(row).select().single();
  if (error) {
    if (error.code === "23505") throw new Error(date ? "That date is already blocked." : "That weekday is already blocked.");
    throw error;
  }
  return data;
}

export async function unblockDay(tenantId, id) {
  const { data, error } = await supabase
    .from("blocked_days")
    .delete()
    .eq("tenant_id", requireTenantId(tenantId))
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("This block was already removed. Refresh to see the latest list.");
}

// Keeps the record; only its status changes. Cancelled bookings are left out
// of public_availability and of the server's overlap checks.
export async function cancelApprovedBooking(tenantId, id, reason = "") {
  const { data, error } = await supabase
    .from("bookings")
    .update({ status: "cancelled", cancellation_reason: reason.trim() || null })
    .eq("tenant_id", requireTenantId(tenantId))
    .eq("id", id)
    .eq("status", "approved")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("This booking is no longer approved. Refresh and try again.");
}

export async function setCustomerBookingPaid(tenantId, id, { paid, paymentMethod = null, paidDate = null }) {
  const fields = paid
    ? { paid: true, payment_method: paymentMethod || null, paid_date: paidDate }
    : { paid: false, payment_method: null, paid_date: null };
  const { data, error } = await supabase
    .from("bookings")
    .update(fields)
    .eq("tenant_id", requireTenantId(tenantId))
    .eq("id", id)
    .in("status", ["approved", "completed"])
    .eq("paid", !paid)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("This booking has changed. Refresh and try again.");
}
