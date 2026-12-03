import { describe, it, expect, vi, beforeEach } from "vitest";

// Tenants are not readable by anonymous visitors: the public lookup goes
// through the get_public_tenant* functions, and the full row (internal
// settings) is only requested when someone is signed in.
const state = vi.hoisted(() => ({ rpcResult: null, session: null, fromCalls: [], fullRow: null }));

vi.mock("../lib/supabaseClient.js", () => ({
  supabase: {
    rpc: vi.fn(async (name, args) => { state.rpcCalls.push({ name, args }); return state.rpcResult; }),
    auth: { getSession: vi.fn(async () => ({ data: { session: state.session } })) },
    from: (table) => {
      state.fromCalls.push(table);
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: state.fullRow, error: null }) };
      return q;
    },
  },
}));

import { fetchTenantBySlug, fetchTenantById } from "../api/tenants.js";
import { toConfig } from "../context/TenantContext.jsx";

const PUBLIC_ROW = { id: "t1", name: "Juan's", slug: "juans", industry: "auto_detailing", tagline: null, business_hours: {}, booking_granularity_min: 60, mobile_travel_buffer_min: 30, timezone: "America/Denver" };

beforeEach(() => {
  state.rpcCalls = [];
  state.fromCalls = [];
  state.session = null;
  state.fullRow = null;
  state.rpcResult = { data: [PUBLIC_ROW], error: null };
});

describe("tenant lookups", () => {
  it("anonymous visitors only call the public function and never touch the tenants table", async () => {
    const t = await fetchTenantBySlug("juans");
    expect(t).toEqual(PUBLIC_ROW);
    expect(state.rpcCalls).toEqual([{ name: "get_public_tenant", args: { p_slug: "juans" } }]);
    expect(state.fromCalls).toEqual([]);
  });

  it("looks up by id through the public function too", async () => {
    await fetchTenantById("t1");
    expect(state.rpcCalls[0]).toEqual({ name: "get_public_tenant_by_id", args: { p_id: "t1" } });
  });

  it("signed-in owners get the full row when row-level security allows it", async () => {
    state.session = { user: { id: "u1" } };
    state.fullRow = { ...PUBLIC_ROW, expense_categories: ["Gas"], payment_methods: ["Cash"] };
    const t = await fetchTenantBySlug("juans");
    expect(t.expense_categories).toEqual(["Gas"]);
  });

  it("signed-in customers (no row access) fall back to the public columns", async () => {
    state.session = { user: { id: "u2" } };
    state.fullRow = null;
    expect(await fetchTenantBySlug("juans")).toEqual(PUBLIC_ROW);
  });

  it("an unknown business is an error", async () => {
    state.rpcResult = { data: [], error: null };
    await expect(fetchTenantBySlug("nope")).rejects.toThrow();
  });

  it("toConfig tolerates the public row (no expense categories / payment methods)", () => {
    const c = toConfig(PUBLIC_ROW);
    expect(c.expenseCategories).toEqual([]);
    expect(c.paymentMethods).toEqual([]);
    expect(c.businessName).toBe("Juan's");
  });
});
