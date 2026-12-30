import { describe, it, expect } from "vitest";
import { analytics, customerRows, dashboardStats } from "../lib/analytics.js";
import { displayStatus, isDayBlocked } from "../lib/bookingControls.js";

const now = new Date("2026-12-30T17:00:00Z");
const tz = "America/Denver";
const b = (o) => ({ profile_id: "p", booking_date: "2026-12-29", start_time: "10:00:00",
  created_at: "2026-12-29T17:00:00Z", updated_at: "2026-12-29T17:00:00Z", price_cents: 10000,
  status: "approved", paid: false, booking_controls: true, services: { name: "Regular" }, ...o });

describe("Juan booking controls", () => {
  it("leaves cancelled bookings out of revenue and KPIs but keeps them in history", () => {
    const done = b({ id: "done", status: "completed" });
    const cancelled = b({ id: "x", status: "cancelled", paid: true, price_cents: 90000, profile_id: "q" });
    const base = analytics([done], now, tz);
    const result = analytics([done, cancelled], now, tz);
    const { cancelled: c1, ...rest1 } = base;
    const { cancelled: c2, ...rest2 } = result;
    expect(rest2).toEqual(rest1);
    expect(c2).toBe(1);
    expect(dashboardStats([done, cancelled], now, tz)).toEqual(dashboardStats([done], now, tz));
    const q = customerRows([cancelled], "2026-12-30")[0];
    expect(q.spendCents).toBe(0);
    expect(q.bookings).toHaveLength(1);
  });

  it("counts an approved paid job as revenue and restores the previous totals on undo", () => {
    const unpaid = b({ id: "a", booking_date: "2026-12-31" });
    const paid = { ...unpaid, paid: true };
    expect(analytics([unpaid], now, tz).revenueCents).toBe(0);
    expect(analytics([paid], now, tz).revenueCents).toBe(10000);
    expect(customerRows([paid], "2026-12-30")[0]).toMatchObject({ spendCents: 10000, visits: 0 });
    expect([displayStatus(unpaid), displayStatus(paid), displayStatus({ ...paid, status: "cancelled" })])
      .toEqual(["approved", "paid", "cancelled"]);
    expect(analytics([{ ...paid, booking_controls: false }], now, tz).revenueCents).toBe(0);
  });

  it("matches specific dates and recurring weekdays", () => {
    const blocks = [{ blocked_date: "2027-01-04", weekday: null }, { blocked_date: null, weekday: 3 }];
    expect(isDayBlocked(blocks, "2027-01-04")).toBe(true);
    expect(isDayBlocked(blocks, "2027-01-06")).toBe(true);
    expect(isDayBlocked(blocks, "2027-01-13")).toBe(true);
    expect(isDayBlocked(blocks, "2027-01-05")).toBe(false);
  });
});
