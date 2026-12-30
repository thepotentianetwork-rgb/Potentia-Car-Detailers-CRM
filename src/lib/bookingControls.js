// Juan's booking controls (juan-booking-controls-migration.sql).
export const bookingControlsEnabled = (tenant) => tenant?.slug === "juans-auto-detailing";

export const isCancelled = (b) => b?.status === "cancelled";

const isJuanBooking = (b) => b?.tenant_slug === "juans-auto-detailing" || b?.booking_controls === true;

// Paid is a separate flag, so undoing a payment returns the booking to
// whatever stage it was in (approved or completed).
export function displayStatus(b) {
  if (b.status !== "cancelled" && b.status !== "declined" && b.paid) return "paid";
  return b.status;
}

// An approved job the customer has already paid for counts as revenue.
export const isPrepaid = (b) => isJuanBooking(b) && b.status === "approved" && !!b.paid;
export const countsAsRevenue = (b) => b.status === "completed" || isPrepaid(b);

export function weekdayOf(dateKey) {
  return new Date(dateKey + "T12:00:00Z").getUTCDay();
}

export function isDayBlocked(blocks, dateKey) {
  if (!blocks?.length || !dateKey) return false;
  const w = weekdayOf(dateKey);
  return blocks.some((d) => d.blocked_date === dateKey || (d.weekday != null && Number(d.weekday) === w));
}

export function recordDate(ts, timeZone) {
  if (!ts) return "";
  return new Date(ts).toLocaleDateString("en-US", { timeZone, year: "numeric", month: "short", day: "numeric" });
}

export function keyDate(key) {
  if (!key) return "";
  return new Date(key + "T12:00:00").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}
