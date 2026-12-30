import { useId, useState } from "react";
import { Check, Receipt, XCircle } from "lucide-react";
import { useTenant } from "../../../context/TenantContext.jsx";
import { cancelApprovedBooking, setCustomerBookingPaid } from "../../../api/bookingControls.js";
import { bookingTitle } from "../../../lib/bookingServices.js";
import { displayStatus, keyDate, recordDate } from "../../../lib/bookingControls.js";
import { dayLabel, iso, minutesToDisplay, pgTimeToMinutes } from "../../../lib/time.js";
import { Panel, Empty, money } from "./ui.jsx";

const LABELS = {
  pending: ["Pending", "bg-[#3A2F12] text-[#E8C46A]"],
  approved: ["Approved", "bg-[#1C2A40] text-[#9DBDEB]"],
  completed: ["Completed", "bg-[#173322] text-[#7FD49A]"],
  paid: ["Paid", "bg-[#12402F] text-[#8DE8B8] ring-1 ring-inset ring-[#2F7A58]"],
  cancelled: ["Cancelled", "bg-[#3B1919] text-[#E59595]"],
  declined: ["Declined", "bg-[#26262A] text-[#A3A6AB]"],
};

export function BookingStatus({ booking }) {
  const status = displayStatus(booking);
  const [label, cls] = LABELS[status] || [status, LABELS.declined[1]];
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1">
      <span data-booking-status={status} className={`inline-block whitespace-nowrap text-[12px] font-semibold px-2.5 py-1 rounded-full ${cls}`}>{label}</span>
      {status === "paid" && (
        <span className="text-[11px] text-[#A3A6AB]">{LABELS[booking.status]?.[0] || booking.status}</span>
      )}
    </span>
  );
}

const input = "w-full min-w-0 bg-[#0D0E10] border border-[#3A3B40] rounded-lg px-3 py-2.5 text-[16px] lg:text-[13px] text-[#ECEDEF] outline-none [color-scheme:dark]";
const btn = "flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap disabled:opacity-50";
const secondary = `${btn} border border-[#3A3B40] text-[#C9CDD3] hover:border-[#6E7176]`;

function BookingCard({ booking: b, customerName, onRefresh, onInvoice }) {
  const { tenant, config } = useTenant();
  const uid = useId();
  const today = iso(new Date(), config.timezone);
  const [mode, setMode] = useState(null); // "cancel" | "pay" | null
  const [reason, setReason] = useState("");
  const [paidDate, setPaidDate] = useState(today);
  const [method, setMethod] = useState(config.paymentMethods?.[0] || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const when = `${dayLabel(new Date(b.booking_date + "T12:00:00"))} · ${minutesToDisplay(pgTimeToMinutes(b.start_time))}`;
  const canPay = b.status === "approved" || b.status === "completed";

  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      setMode(null);
      onRefresh();
    } catch (e) {
      setError(e.message || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const savePayment = () => {
    if (!paidDate) { setError("Choose the date the customer paid."); return; }
    if (paidDate > today) { setError("The paid date cannot be in the future."); return; }
    run(() => setCustomerBookingPaid(tenant.id, b.id, { paid: true, paymentMethod: method, paidDate }));
  };

  return (
    <li data-testid="customer-booking" data-booking-id={b.id} className="bg-[#18181B] border border-[#2A2B2F] rounded-lg p-3 text-[13px]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold text-[#ECEDEF] break-words">{bookingTitle(b)}</div>
          <div className="text-[12px] text-[#A3A6AB] mt-0.5">
            {when} · <span className={b.status === "cancelled" ? "line-through" : ""}>{money(b.price_cents)}</span>
          </div>
          {b.vehicles?.label && <div className="text-[12px] text-[#8E9196] break-words">{b.vehicles.label}</div>}
          {b.type === "mobile" && b.mobile_address && <div className="text-[12px] text-[#8E9196] break-words">Mobile · {b.mobile_address}</div>}
        </div>
        <div className="shrink-0"><BookingStatus booking={b} /></div>
      </div>

      {b.status === "cancelled" && (
        <div className="mt-2 text-[12px] text-[#A3A6AB] break-words">
          Cancelled{b.cancelled_at ? ` ${recordDate(b.cancelled_at, config.timezone)}` : ""}
          {b.cancellation_reason && <div>Reason: {b.cancellation_reason}</div>}
          <div>Not included in invoices or revenue.</div>
          {b.paid && <div className="text-[#E8C46A]">A payment was recorded before cancellation.</div>}
        </div>
      )}
      {b.status !== "cancelled" && b.paid && (
        <div className="mt-2 text-[12px] text-[#7FD49A]">
          Paid{b.paid_date ? ` ${keyDate(b.paid_date)}` : ""}{b.payment_method ? ` · ${b.payment_method}` : ""}
        </div>
      )}

      {!mode && (
        <div className="flex flex-wrap gap-2 mt-3 empty:hidden">
          {canPay && !b.paid && (
            <button type="button" disabled={busy} onClick={() => { setError(""); setPaidDate(today); setMode("pay"); }}
              className={`${btn} bg-gradient-to-b from-[#E6E8EB] to-[#B9BDC3] text-[#0A0A0B]`}>
              <Check size={14} className="max-[399px]:hidden" /> Mark paid
            </button>
          )}
          {canPay && b.paid && (
            <button type="button" disabled={busy}
              onClick={() => run(() => setCustomerBookingPaid(tenant.id, b.id, { paid: false }))}
              className={secondary}>
              {busy ? "Saving…" : "Undo paid"}
            </button>
          )}
          {((b.status === "approved" && b.paid) || b.status === "completed") && (
            <button type="button" disabled={busy} onClick={() => onInvoice(b)} className={secondary}>
              <Receipt size={14} className="max-[399px]:hidden" /> Invoice
            </button>
          )}
          {b.status === "approved" && (
            <button type="button" disabled={busy} onClick={() => { setError(""); setReason(""); setMode("cancel"); }}
              className={`${btn} border border-[#6A3030] text-[#E59595] hover:bg-[#3B1919]`}>
              <XCircle size={14} className="max-[399px]:hidden" /> Cancel booking
            </button>
          )}
        </div>
      )}

      {mode === "cancel" && (
        <div role="group" aria-label="Confirm cancellation" className="mt-3 border-t border-[#3A3B40] pt-3 space-y-2.5">
          <div className="font-semibold text-[#ECEDEF]">Cancel this booking?</div>
          <p className="text-[12px] text-[#C9CDD3]">
            {customerName} · {when}. The time will open up again on the booking website, and this booking won't count toward invoices or revenue. The customer won't be sent a message.
          </p>
          {b.paid && (
            <p className="text-[12px] text-[#E8C46A]">
              This booking is marked paid. Cancelling it removes it from your totals; handle any refund with the customer directly.
            </p>
          )}
          <label htmlFor={`${uid}-reason`} className="block text-[12px] text-[#A3A6AB]">Reason (optional)</label>
          <textarea id={`${uid}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2}
            placeholder="Customer cancelled" className={input} disabled={busy} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => { setMode(null); setError(""); }} className={secondary}>Keep booking</button>
            <button type="button" disabled={busy} onClick={() => run(() => cancelApprovedBooking(tenant.id, b.id, reason))}
              className={`${btn} bg-[#C94F4F] text-white hover:bg-[#D85E5E]`}>
              {busy ? "Cancelling…" : "Yes, cancel"}
            </button>
          </div>
        </div>
      )}

      {mode === "pay" && (
        <div role="group" aria-label="Record payment" className="mt-3 border-t border-[#3A3B40] pt-3 space-y-2.5">
          <div className="font-semibold text-[#ECEDEF]">Mark {money(b.price_cents)} as paid</div>
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
            <div className="min-w-0">
              <label htmlFor={`${uid}-date`} className="block text-[12px] text-[#A3A6AB] mb-1">Paid date</label>
              <input id={`${uid}-date`} type="date" value={paidDate} max={today} onChange={(e) => setPaidDate(e.target.value)} className={input} disabled={busy} />
            </div>
            <div className="min-w-0">
              <label htmlFor={`${uid}-method`} className="block text-[12px] text-[#A3A6AB] mb-1">Payment method</label>
              <select id={`${uid}-method`} value={method} onChange={(e) => setMethod(e.target.value)} className={input} disabled={busy}>
                {(config.paymentMethods || []).map((m) => <option key={m} value={m}>{m}</option>)}
                <option value="">Not specified</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => { setMode(null); setError(""); }} className={secondary}>Back</button>
            <button type="button" disabled={busy} onClick={savePayment} className={`${btn} bg-[#E6E8EB] text-[#0A0A0B]`}>
              {busy ? "Saving…" : "Save as paid"}
            </button>
          </div>
        </div>
      )}

      {error && <div role="alert" className="mt-2 text-[12px] text-[#E59595]">{error}</div>}
    </li>
  );
}

export function CustomerBookings({ customer, onRefresh, onInvoice }) {
  const [showAll, setShowAll] = useState(false);
  // Open appointments first (soonest at top), then everything else, newest first.
  const key = (b) => `${b.booking_date} ${b.start_time}`;
  const isOpen = (b) => b.status === "approved" || b.status === "pending";
  const active = customer.bookings
    .filter(isOpen)
    .sort((a, b) => key(a).localeCompare(key(b)));
  const rest = customer.bookings
    .filter((b) => !isOpen(b))
    .sort((a, b) => key(b).localeCompare(key(a)));
  const list = [...active, ...rest];
  const limit = 8;
  const shown = showAll ? list : list.slice(0, limit);

  return (
    <Panel title="Bookings">
      {list.length === 0 ? <Empty>No bookings yet.</Empty> : (
        <ul className="space-y-2.5" aria-label="Customer bookings">
          {shown.map((b) => (
            <BookingCard key={b.id} booking={b} customerName={customer.name} onRefresh={onRefresh} onInvoice={onInvoice} />
          ))}
        </ul>
      )}
      {!showAll && list.length > limit && (
        <button type="button" onClick={() => setShowAll(true)} className={`${secondary} w-full mt-2.5`}>
          Show all {list.length} bookings
        </button>
      )}
    </Panel>
  );
}
