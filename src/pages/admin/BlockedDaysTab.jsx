import { useEffect, useState } from "react";
import { CalendarOff } from "lucide-react";
import { useTenant } from "../../context/TenantContext.jsx";
import { fetchBlockedDays, blockDay, unblockDay } from "../../api/bookingControls.js";
import { isDayBlocked, weekdayOf } from "../../lib/bookingControls.js";
import { iso } from "../../lib/time.js";
import { bookingTitle } from "../../lib/bookingServices.js";
import { LoadingBox } from "../../components/LoadingBox.jsx";
import { useBranding } from "../../tenants/branding.js";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const input = "w-full min-w-0 bg-[#0D0E10] border border-[#3A3B40] rounded-lg px-3 py-2.5 text-[16px] lg:text-[13px] text-[#ECEDEF] outline-none [color-scheme:dark]";
const fullDate = (key) => new Date(key + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

export function BlockedDaysTab({ bookings = [] }) {
  const { tenant, config } = useTenant();
  const branding = useBranding();
  const today = iso(new Date(), config.timezone);
  const [blocks, setBlocks] = useState(null);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => fetchBlockedDays(tenant.id).then(setBlocks).catch((e) => setError(e.message));
  useEffect(() => {
    let live = true;
    fetchBlockedDays(tenant.id)
      .then((rows) => { if (live) setBlocks(rows); })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [tenant.id]);

  const existingOn = (target) => bookings.filter((b) =>
    b.booking_date >= today && (b.status === "pending" || b.status === "approved") && isDayBlocked([target], b.booking_date));

  const run = async (fn, success) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
      await load();
      setMessage(success);
    } catch (e) {
      setError(e.message || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (!date) { setError("Pick a date to block."); return; }
    if (date < today) { setError("Pick today or a future date."); return; }
    const count = existingOn({ blocked_date: date, weekday: null }).length;
    const success = `${fullDate(date)} is blocked on the booking website.` +
      (count ? ` ${count} existing booking${count === 1 ? " is" : "s are"} still on that day; cancel or reschedule from Customers if needed.` : "");
    run(async () => {
      await blockDay(tenant.id, { date, note });
      setDate("");
      setNote("");
    }, success);
  };

  const specific = (blocks || []).filter((b) => b.blocked_date && b.blocked_date >= today);
  const weekly = new Map((blocks || []).filter((b) => b.weekday != null).map((b) => [Number(b.weekday), b]));
  const previewConflicts = date ? existingOn({ blocked_date: date, weekday: null }) : [];

  const toggleWeekday = (w) => {
    const existing = weekly.get(w);
    if (existing) {
      run(() => unblockDay(tenant.id, existing.id), `${WEEKDAYS[w]}s are open again on the booking website.`);
    } else {
      const count = existingOn({ blocked_date: null, weekday: w }).length;
      run(() => blockDay(tenant.id, { weekday: w }),
        `Every ${WEEKDAYS[w]} is now blocked on the booking website.` +
        (count ? ` ${count} existing booking${count === 1 ? "" : "s"} kept.` : ""));
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="bg-[#131315] border border-[#26262A] rounded-xl p-4 space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-[#ECEDEF]"><CalendarOff size={17} /> Block a day</h2>
          <p className="text-[12px] text-[#8E9196] mt-1">Customers won't be able to book this day on your website. Notes are private to you.</p>
        </div>
        <div>
          <label htmlFor="block-date" className="block text-[12px] text-[#C9CDD3] mb-1">Date</label>
          <input id="block-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={input} disabled={busy} required />
        </div>
        <div>
          <label htmlFor="block-note" className="block text-[12px] text-[#C9CDD3] mb-1">Note (optional)</label>
          <input id="block-note" type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Facebook booking" className={input} disabled={busy} />
        </div>
        {previewConflicts.length > 0 && (
          <div className="text-[12px] text-[#E8C46A] bg-[#3A2F12] rounded-lg p-2.5">
            You already have {previewConflicts.length} booking{previewConflicts.length === 1 ? "" : "s"} on this day:
            <ul className="list-disc ml-4 mt-1">
              {previewConflicts.map((b) => <li key={b.id}>{b.profiles?.full_name || "Customer"} · {bookingTitle(b)}</li>)}
            </ul>
            Blocking the day won't cancel existing bookings.
          </div>
        )}
        {date && (branding.closedWeekdays || []).includes(weekdayOf(date)) && (
          <p className="text-[12px] text-[#8E9196]">{WEEKDAYS[weekdayOf(date)]}s are already closed.</p>
        )}
        <button type="submit" disabled={busy || !blocks}
          className="w-full min-h-11 bg-gradient-to-b from-[#E6E8EB] to-[#B9BDC3] text-[#0A0A0B] text-[13px] font-semibold rounded-lg disabled:opacity-50">
          {busy ? "Saving…" : "Block this day"}
        </button>
      </form>

      {error && <div role="alert" className="text-[12px] text-[#E59595] bg-[#3B1919] rounded-lg p-3">{error}</div>}
      {message && <div role="status" className="text-[12px] text-[#7FD49A] bg-[#173322] rounded-lg p-3">{message}</div>}

      <section className="bg-[#131315] border border-[#26262A] rounded-xl p-4">
        <h2 className="text-[15px] font-semibold text-[#ECEDEF] mb-3">Blocked dates</h2>
        {!blocks ? (error ? null : <LoadingBox />) : specific.length === 0 ? (
          <div className="text-center py-6 text-[13px] text-[#6E7176] border border-dashed border-[#26262A] rounded-lg">No upcoming blocked dates.</div>
        ) : (
          <ul className="divide-y divide-[#26262A]" aria-label="Blocked dates">
            {specific.map((b) => {
              const count = existingOn(b).length;
              return (
                <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#ECEDEF]">{fullDate(b.blocked_date)}</div>
                    {b.note && <div className="text-[12px] text-[#A3A6AB] break-words whitespace-pre-wrap">{b.note}</div>}
                    {count > 0 && <div className="text-[12px] text-[#E8C46A]">{count} existing booking{count === 1 ? "" : "s"} on this day</div>}
                  </div>
                  <button type="button" disabled={busy} aria-label={`Unblock ${fullDate(b.blocked_date)}`}
                    onClick={() => run(() => unblockDay(tenant.id, b.id), `${fullDate(b.blocked_date)} was unblocked.` +
                      (weekly.has(weekdayOf(b.blocked_date)) ? " Its weekday is still blocked every week." : ""))}
                    className="shrink-0 min-h-11 px-3 rounded-lg border border-[#3A3B40] text-[12px] font-semibold text-[#C9CDD3] hover:border-[#6E7176] disabled:opacity-50">
                    Unblock
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="bg-[#131315] border border-[#26262A] rounded-xl p-4">
        <h2 className="text-[15px] font-semibold text-[#ECEDEF]">Weekly days off</h2>
        <p className="text-[12px] text-[#8E9196] mt-1 mb-3">Tap a day to block it every week. Tap again to open it.</p>
        <div className="grid grid-cols-2 min-[400px]:grid-cols-3 gap-2">
          {[1, 2, 3, 4, 5, 6, 0].map((w) => {
            const closed = (branding.closedWeekdays || []).includes(w);
            const off = closed || weekly.has(w);
            return (
              <button key={w} type="button" aria-pressed={off} disabled={busy || !blocks || closed}
                onClick={() => toggleWeekday(w)}
                className={`min-h-12 rounded-lg border px-2 py-2 text-[13px] font-semibold disabled:cursor-not-allowed ${
                  off ? "bg-[#3B1919] border-[#6A3030] text-[#E59595]" : "bg-[#18181B] border-[#3A3B40] text-[#C9CDD3]"}`}>
                <span className="block">{WEEKDAYS[w]}</span>
                <span className="block text-[11px] font-normal">{closed ? "Always closed" : off ? "Blocked" : "Open"}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
