import { useState, useEffect, useMemo } from "react";
import ServiceAddressFields from "../components/ServiceAddressFields";
import { emptyServiceAddress, serviceAddressError, composeServiceAddress, zipOf } from "../lib/serviceAddress";
import { Clock, Building2, Home, ChevronLeft, ChevronRight } from "lucide-react";
import { useTenant } from "../context/TenantContext.jsx";
import { fetchServices } from "../api/services.js";
import { fetchAvailability, requestBooking } from "../api/bookings.js";
import { JumpToDate } from "../components/JumpToDate.jsx";
import { fetchPublicBlockedDays } from "../api/bookingControls.js";
import { bookingControlsEnabled, isDayBlocked } from "../lib/bookingControls.js";
import { getAvailableStarts, getBookingDays, dayIndexOnOrAfter, iso, minutesToDisplay, minutesToPgTime, earliestStartFor } from "../lib/time.js";
import { normalizePhone, formatPhone, isValidZip, isValidEmail } from "../lib/contact.js";
import { useBranding, priceLabel } from "../tenants/branding.js";
import { buildBookingAlert, sendBookingAlert } from "../lib/bookingAlert.js";
import { minutesText } from "../lib/addons.js";
import { serviceTotals } from "../lib/bookingServices.js";
import { ServicePicker } from "../components/ServicePicker.jsx";
import { LoadingBox } from "../components/LoadingBox.jsx";
import { ErrorBox } from "../components/ErrorBox.jsx";
import { useLang } from "../i18n/index.jsx";
import { serviceName, priceLabelFor } from "../i18n/services.js";
import { formatDay, formatTime, formatDuration } from "../i18n/format.js";

const inputCls = "w-full bg-[var(--brand-input)] border border-[var(--brand-border)] rounded-lg px-3.5 py-2.5 text-sm outline-none";
const labelCls = "text-[11px] uppercase tracking-wide text-[var(--brand-muted)] mb-1.5 block";

// Used by signed-in customers and by guests (guest=true, no session). Both
// book through request_booking(); guests also give name / phone / email / ZIP.
// `customer` ({ name, phone, email }) is the signed-in customer, used only for
// the owner's email alert.
export function BookingFlow({ guest = false, customer = null, onConfirm }) {
  const { tenant, config } = useTenant();
  const branding = useBranding();
  // Customer-facing copy follows the language toggle; what goes to the
  // server and the owner alert stays the same (English names, 24h times).
  const { lang, t, tm } = useLang();
  const closedWeekdays = branding.closedWeekdays;
  // Every day the business is open from today through BOOKING_WINDOW_DAYS
  // ahead (the window request_booking() accepts). Days are local-noon Dates
  // holding the business's calendar date, so getDay() is the business's weekday.
  const days = useMemo(
    () => getBookingDays(config.timezone).filter((d) => !closedWeekdays.includes(d.getDay())),
    [config.timezone, closedWeekdays]
  );
  const [services, setServices] = useState(null);
  // Any number of services in one booking; the first is preselected.
  const [serviceIds, setServiceIds] = useState([]);
  // mobileServiceEnabled: false (Juan, winter) hides Mobile and locks drop-off.
  const mobileEnabled = branding.mobileServiceEnabled !== false;
  const [typeChoice, setType] = useState("dropoff");
  const type = mobileEnabled ? typeChoice : "dropoff";
  const [vehicle, setVehicle] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [serviceAddr, setServiceAddr] = useState(emptyServiceAddress);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestZip, setGuestZip] = useState("");
  // Honeypot: hidden from people, but form-filling bots tend to fill it in.
  const [website, setWebsite] = useState("");
  // Optional SMS consent (branding.smsConsentEnabled). Unchecked by default, never required.
  const smsConsentShown = branding.smsConsentEnabled === true;
  const [smsConsent, setSmsConsent] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);
  const [dayBookings, setDayBookings] = useState([]);
  const [slotsVersion, setSlotsVersion] = useState(0);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const controls = bookingControlsEnabled(tenant);
  const [blocked, setBlocked] = useState({ status: "loading", rows: [] });

  const selectedDay = days[dayIndex];
  const dateKey = iso(selectedDay);
  // Price and length of the WHOLE job (every chosen service). Open slots are
  // computed with the total so the booking fits; the server re-checks it.
  const totals = serviceTotals(services, serviceIds);
  const picked = totals.selected.length > 0;
  const serviceNames = totals.selected.map((s) => s.name).join(" + ");
  const shownServiceNames = totals.selected.map((s) => serviceName(s, lang)).join(" + ");
  // "From $X" pricing (tenant file) carries over when any chosen service has it.
  const totalLabel = (cents) =>
    totals.selected.some((s) => priceLabel(s, branding).startsWith("From")) ? `From $${(cents / 100).toFixed(0)}` : `$${(cents / 100).toFixed(0)}`;
  const shownTotalLabel = (cents) => totalLabel(cents).replace(/^From (.*)$/, (_, p) => t("book.from", { price: p }));
  // Today, hide start times that already passed (plus the lead time) in the
  // business's timezone; the server enforces the same rule.
  const minStart = earliestStartFor(dateKey, new Date(), config.timezone);

  useEffect(() => {
    fetchServices(tenant.id)
      .then((s) => { setServices(s); setServiceIds(s[0] ? [s[0].id] : []); })
      .catch((e) => setError(e.message));
  }, [tenant.id]);

  useEffect(() => {
    setLoadingSlots(true);
    fetchAvailability(dateKey, tenant.id)
      .then(setDayBookings)
      .catch((e) => setError(e.message))
      .finally(() => setLoadingSlots(false));
  }, [dateKey, tenant.id, slotsVersion]);

  useEffect(() => {
    if (!controls) return;
    let live = true;
    let request = 0;
    const load = () => {
      const current = ++request;
      return fetchPublicBlockedDays(tenant.id)
        .then((rows) => { if (live && current === request) setBlocked({ status: "ready", rows }); })
        .catch(() => { if (live && current === request) setBlocked({ status: "error", rows: [] }); });
    };
    load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [controls, tenant.id, dateKey, slotsVersion]);

  const dayBlocked = controls && blocked.status === "ready" && isDayBlocked(blocked.rows, dateKey);
  const blocksUnknown = controls && blocked.status !== "ready";
  const es = lang === "es";
  const unavailableText = "This day is unavailable. Please pick another day.";

  const availableStarts = useMemo(() => {
    if (!picked || dayBlocked || blocksUnknown) return [];
    return getAvailableStarts(dayBookings, totals.durationMin, type, config.businessHours, config.bookingGranularityMin, config.mobileTravelBufferMin, minStart);
  }, [dayBookings, picked, totals.durationMin, type, config, minStart, dayBlocked, blocksUnknown]);

  const validate = () => {
    if (!picked) return "Pick at least one service.";
    if (guest) {
      if (guestName.trim().length < 2) return "Enter your name.";
      if (!normalizePhone(guestPhone)) return "Enter a 10-digit mobile phone number.";
      if (guestEmail.trim() && !isValidEmail(guestEmail)) return "Enter a valid email or leave it blank.";
      if (guestZip.trim() && !isValidZip(guestZip)) return "Enter a 5-digit ZIP code.";
    }
    if (vehicle.trim().length < 2) return "Enter your vehicle (e.g. 2021 Ford F-150).";
    if (type === "mobile") { const e = serviceAddressError(serviceAddr); if (e) return e; }
    return "";
  };

  const submitBooking = async (startMinutes) => {
    const problem = validate();
    if (problem) { setError(problem); return; }
    if (dayBlocked || blocksUnknown) { setError(dayBlocked ? unavailableText : "Couldn't check availability. Please try again."); return; }
    const confirmation = {
      dateLabel: formatDay(selectedDay, lang),
      time: formatTime(startMinutes, lang),
      service: shownServiceNames,
      // raw values, so the confirmation can re-format if the language changes
      day: selectedDay,
      startMinutes,
      services: totals.selected,
      type,
      guest,
      name: guest ? guestName.trim() : undefined,
      phone: guest ? formatPhone(guestPhone) : undefined,
    };
    // A filled honeypot means a bot: look successful, send nothing.
    if (guest && website) { onConfirm(confirmation); return; }
    setSubmitting(true);
    setError("");
    try {
      const created = await requestBooking({
        tenantSlug: tenant.slug,
        serviceIds: totals.selected.map((s) => s.id),
        bookingDate: dateKey,
        startTime: minutesToPgTime(startMinutes),
        type,
        vehicleLabel: vehicle.trim(),
        vehicleColor: vehicleColor.trim(),
        mobileAddress: type === "mobile" ? composeServiceAddress(serviceAddr) : "",
        ...(guest && {
          guestName: guestName.trim(),
          guestPhone: normalizePhone(guestPhone),
          guestEmail: guestEmail.trim(),
          guestZip: guestZip.trim() || (type === "mobile" ? zipOf(serviceAddr) : ""),
        }),
      });
      alertOwner(created, startMinutes);
      onConfirm(confirmation);
    } catch (e) {
      setError(e.message);
      // The slot may have just been taken; reload so it disappears.
      setSlotsVersion((v) => v + 1);
    } finally {
      setSubmitting(false);
    }
  };

  // Fire-and-forget email to the owner. The booking is already saved; nothing
  // here may throw into the booking flow or delay the confirmation.
  const alertOwner = (created, startMinutes) => {
    try {
      const url = branding.bookingAlertFormspreeUrl;
      if (!url) return;
      const payload = buildBookingAlert({
        businessName: config.businessName,
        guest,
        customerName: guest ? guestName.trim() : customer?.name,
        phone: formatPhone(guest ? guestPhone : customer?.phone ?? ""),
        email: guest ? guestEmail.trim() : customer?.email,
        zip: guest ? guestZip.trim() || (type === "mobile" ? zipOf(serviceAddr) : "") : undefined,
        vehicle: vehicle.trim(),
        vehicleColor: vehicleColor.trim(),
        service: serviceNames,
        price: totalLabel(totals.priceCents),
        ...(totals.selected.length > 1 && {
          services: totals.selected,
          totalPrice: totalLabel(totals.priceCents),
        }),
        totalDuration: minutesText(totals.durationMin),
        type,
        mobileAddress: type === "mobile" ? composeServiceAddress(serviceAddr) : "",
        dateKey,
        time: minutesToDisplay(startMinutes),
        ownerLink: `${window.location.origin}/crm/${tenant.slug}`,
        bookingId: created?.booking_id,
        ...(smsConsentShown && { smsConsent }),
      });
      sendBookingAlert(url, payload);
    } catch (e) {
      console.warn("Booking alert failed:", e?.message || e);
    }
  };

  if (!services) return <LoadingBox center />;

  return (
    <main className="flex-1 px-5 py-6 lg:py-10 max-w-md lg:max-w-3xl mx-auto w-full">
      <h1 style={{ fontFamily: "var(--brand-font-heading)" }} className="text-lg font-bold mb-1">{t("book.title")}</h1>
      {guest ? (
        <p className="text-[13px] text-[var(--brand-muted)] mb-5">{t("book.guestIntro", { business: config.businessName })}</p>
      ) : (
        <div className="mb-3" />
      )}

      {/* Phones: one column. Desktop: contact, vehicle and drop-off/mobile on
          the left; services, date and start times on the right. */}
      <div className="lg:grid lg:grid-cols-2 lg:gap-10 lg:items-start">
      <div data-testid="booking-col-details">
      {guest && (
        <>
          <label htmlFor="guest-name" className={labelCls}>{t("book.name")}</label>
          <input id="guest-name" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder={t("book.namePh")}
            autoComplete="name" required className={`${inputCls} mb-3.5`} />

          <label htmlFor="guest-phone" className={labelCls}>{t("book.phone")}</label>
          <input id="guest-phone" type="tel" inputMode="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)}
            placeholder="(555) 123-4567" autoComplete="tel" required className={`${inputCls} mb-3.5`} />

          <div className="flex gap-2.5 mb-5">
            <div className="flex-[2]">
              <label htmlFor="guest-email" className={labelCls}>{t("book.email")}</label>
              <input id="guest-email" type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)}
                placeholder={t("book.emailPh")} autoComplete="email" className={inputCls} />
            </div>
            <div className="flex-1">
              <label htmlFor="guest-zip" className={labelCls}>{t("book.zipOptional")}</label>
              <input id="guest-zip" inputMode="numeric" maxLength={5} value={guestZip} onChange={(e) => setGuestZip(e.target.value)}
                placeholder={branding.zipPlaceholder} autoComplete="postal-code" className={inputCls} />
            </div>
          </div>

          {smsConsentShown && <SmsConsentBox checked={smsConsent} onChange={setSmsConsent} slug={tenant.slug} business={config.businessName} lang={lang} />}

          <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
            <label htmlFor="guest-website">Website</label>
            <input id="guest-website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>
        </>
      )}

      <div className="flex gap-2.5 mb-5">
        <div className="flex-[2]">
          <label htmlFor="vehicle" className={labelCls}>{t("book.vehicle")}</label>
          <input id="vehicle" value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder={t("book.vehiclePh")} className={inputCls} />
        </div>
        <div className="flex-1">
          <label htmlFor="vehicle-color" className={labelCls}>{t("book.color")}</label>
          <input id="vehicle-color" maxLength={30} value={vehicleColor} onChange={(e) => setVehicleColor(e.target.value)} placeholder={t("book.colorPh")} className={inputCls} />
        </div>
      </div>

      <label className="text-[11px] uppercase tracking-wide text-[var(--brand-muted)] mb-1.5 block">{t(mobileEnabled ? "book.where" : "book.dropoff")}</label>
      {mobileEnabled && (
      <div className="flex gap-2.5 mb-2">
        <button type="button" onClick={() => setType("dropoff")} className={`flex-1 flex items-center justify-center gap-1.5 text-sm py-2.5 rounded-lg border transition-colors ${type === "dropoff" ? "border-[var(--brand-soft)] text-[var(--brand-text)]" : "border-[var(--brand-border)] text-[var(--brand-muted)]"}`}>
          <Building2 size={13} /> {t("book.dropoff")}
        </button>
        <button type="button" onClick={() => setType("mobile")} className={`flex-1 flex items-center justify-center gap-1.5 text-sm py-2.5 rounded-lg border transition-colors ${type === "mobile" ? "border-[var(--brand-soft)] text-[var(--brand-text)]" : "border-[var(--brand-border)] text-[var(--brand-muted)]"}`}>
          <Home size={13} /> {t("book.mobile")}
        </button>
      </div>
      )}
      {type === "mobile" && (
        <ServiceAddressFields value={serviceAddr} onChange={setServiceAddr} inputCls={inputCls} className="mb-5 mt-2" />
      )}
      {type !== "mobile" && ((lang === "es" && branding.es?.dropoffNote) || branding.dropoffNote) && (
        <p className="text-[12px] text-[var(--brand-muted)] mt-2 mb-5">{(lang === "es" && branding.es?.dropoffNote) || branding.dropoffNote}</p>
      )}
      {type !== "mobile" && !branding.dropoffNote && branding.contact?.address && (
        <p className="text-[12px] text-[var(--brand-muted)] mt-2 mb-5">{t("home.dropoffAt", { address: branding.contact.address })}</p>
      )}
      {type !== "mobile" && !branding.dropoffNote && !branding.contact?.address && <div className="mb-3" />}

      </div>
      <div data-testid="booking-col-time">
      <ServicePicker services={services} selectedIds={serviceIds} onChange={setServiceIds}
        priceText={(s) => priceLabelFor(s, branding, lang)} className="mb-2" />
      <p data-testid="booking-total" className="text-[12px] text-[var(--brand-muted)] mb-5">
        {picked ? t("book.total", { price: shownTotalLabel(totals.priceCents), duration: formatDuration(totals.durationMin, lang) }) : t("book.pickService")}
      </p>

      <label className="text-[11px] uppercase tracking-wide text-[var(--brand-muted)] mb-1.5 block">{t("book.date")}</label>
      <div className="flex items-center gap-2 mb-5">
        <button aria-label={t("book.prevDay")} onClick={() => setDayIndex((i) => Math.max(0, i - 1))} disabled={dayIndex === 0} className="p-1.5 border border-[var(--brand-border)] rounded-md text-[var(--brand-muted)] disabled:opacity-30"><ChevronLeft size={14} /></button>
        <div data-testid="selected-booking-day" data-unavailable={dayBlocked ? "true" : undefined}
          className={`flex-1 text-center border rounded-lg py-2.5 text-sm font-medium ${dayBlocked ? "bg-[#3f3f46]/40 border-[#71717a] text-[#a1a1aa]" : "bg-[var(--brand-surface)] border-[var(--brand-border)]"}`}>
          {formatDay(selectedDay, lang)}
          {dayBlocked && <span className="block text-[12px] font-normal">{es ? "No disponible" : "Unavailable"}</span>}
        </div>
        <button aria-label={t("book.nextDay")} onClick={() => setDayIndex((i) => Math.min(days.length - 1, i + 1))} disabled={dayIndex === days.length - 1} className="p-1.5 border border-[var(--brand-border)] rounded-md text-[var(--brand-muted)] disabled:opacity-30"><ChevronRight size={14} /></button>
      </div>
      {controls && blocked.status === "ready" && (
        <div className="grid grid-cols-6 gap-1.5 -mt-3 mb-5" aria-label={es ? "Fechas cercanas" : "Nearby dates"} data-testid="booking-day-strip">
          {days.slice(Math.floor(dayIndex / 6) * 6, Math.floor(dayIndex / 6) * 6 + 6).map((d, offset) => {
            const i = Math.floor(dayIndex / 6) * 6 + offset;
            const off = isDayBlocked(blocked.rows, iso(d));
            const selected = i === dayIndex;
            return (
              <button key={iso(d)} type="button" disabled={off || submitting}
                aria-pressed={selected}
                aria-label={`${es ? "Elegir" : "Choose"} ${formatDay(d, lang)}${off ? (es ? ", no disponible" : ", unavailable") : ""}`}
                onClick={() => { setError(""); setDayIndex(i); }}
                className={`min-w-0 min-h-12 rounded-lg border px-0.5 py-1.5 text-center leading-tight ${
                  off ? "bg-[#71717a]/25 border-[var(--brand-border)] text-[#a1a1aa] opacity-60 cursor-not-allowed"
                    : selected ? "bg-[var(--brand-surface)] border-[var(--brand-text)] text-[var(--brand-text)] font-semibold"
                    : "bg-[var(--brand-surface)] border-[var(--brand-border)] text-[var(--brand-muted)] hover:border-[var(--brand-border-hover)]"}`}>
                <span className="block text-[11px] truncate">{d.toLocaleDateString(es ? "es-US" : "en-US", { weekday: "short" })}</span>
                <span className={`block text-sm ${off ? "line-through" : ""}`}>{d.getDate()}</span>
                {off && <span className="block text-[9px] tracking-tight truncate" aria-hidden="true">{es ? "Cerrado" : "Off"}</span>}
              </button>
            );
          })}
        </div>
      )}
      <JumpToDate days={days} index={dayIndex} onPick={setDayIndex} label={t("book.jumpToDate")}
        className="-mt-3 mb-5 w-full bg-[var(--brand-input)] border border-[var(--brand-border)] rounded-lg px-3 py-2 text-[13px] text-[var(--brand-text)] outline-none [color-scheme:dark]" />

      <label className="text-[11px] uppercase tracking-wide text-[var(--brand-muted)] mb-1.5 block">{t("book.startTimes")}</label>
      {error && <ErrorBox message={tm(error)} />}
      {controls && blocked.status === "error" ? (
        <div role="alert" className="text-center py-6 px-3 text-[13px] border border-dashed border-[var(--brand-border)] rounded-lg mb-2">
          <p className="mb-3">{es ? "No pudimos verificar la disponibilidad. Inténtalo de nuevo." : "Couldn't check availability. Please try again."}</p>
          <button type="button" onClick={() => { setBlocked({ status: "loading", rows: [] }); setSlotsVersion((v) => v + 1); }}
            className="border border-[var(--brand-border)] rounded-lg px-4 py-2">
            {es ? "Reintentar" : "Try again"}
          </button>
        </div>
      ) : dayBlocked ? (
        <div data-testid="blocked-booking-day" role="status"
          className="text-center py-8 px-3 text-[13px] bg-[#71717a]/25 text-[#a1a1aa] border border-dashed border-[#71717a] rounded-lg mb-2">
          {es ? "Este día no está disponible. Elige otro día." : unavailableText}
          {(() => {
            const next = days.findIndex((d, i) => i > dayIndex && !isDayBlocked(blocked.rows, iso(d)));
            return next < 0 ? null : (
              <button type="button" onClick={() => { setError(""); setDayIndex(next); }}
                className="block mx-auto mt-3 border border-[var(--brand-border)] bg-[var(--brand-surface)] text-[var(--brand-text)] rounded-lg px-4 py-2">
                {es ? "Siguiente día disponible" : "Next available day"}
              </button>
            );
          })()}
        </div>
      ) : loadingSlots || blocksUnknown ? (
        <LoadingBox />
      ) : availableStarts.length === 0 ? (
        <div className="text-center py-8 text-[13px] text-[var(--brand-subtle)] border border-dashed border-[var(--brand-border)] rounded-lg mb-2">{!picked
            ? t("book.pickServiceForTimes")
            : totals.selected.length > 1
            ? t("book.noFitMulti", { services: shownServiceNames, duration: formatDuration(totals.durationMin, lang) })
            : t("book.noFit")}</div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 mb-2">
          {availableStarts.map((mins) => (
            <button key={mins} disabled={submitting} onClick={() => submitBooking(mins)}
              className="flex items-center justify-center gap-1.5 text-sm py-2.5 rounded-lg border border-[var(--brand-border)] hover:border-[var(--brand-border-hover)] transition-colors disabled:opacity-50">
              <Clock size={12} /> {formatTime(mins, lang)}
            </button>
          ))}
        </div>
      )}
      </div>
      </div>
    </main>
  );
}

// Optional SMS opt-in checkbox for A2P 10DLC compliance. Unchecked by default
// and never required to book. Links open the shop's Privacy and Terms pages.
function SmsConsentBox({ checked, onChange, slug, business, lang }) {
  const es = lang === "es";
  return (
    <div className="mb-5 -mt-1" data-testid="sms-consent">
      <label htmlFor="sms-consent" className="flex items-start gap-3 cursor-pointer text-[12.5px] leading-relaxed text-[var(--brand-soft)]">
        <input id="sms-consent" name="smsConsent" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--brand-primary)]" />
        <span>
          {es
            ? "Sí, quiero recibir mensajes de texto de " + business + " con confirmaciones de citas, recordatorios y actualizaciones sobre mi reserva. (opcional)"
            : "Yes, text me appointment confirmations, reminders and updates from " + business + ". (optional)"}{" "}
          Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not a condition of purchase.{" "}
          {es ? "Consulta nuestra " : "See our "}
          <a href={"/crm/" + slug + "/privacy"} target="_blank" rel="noopener" className="underline underline-offset-2">{es ? "Política de Privacidad" : "Privacy Policy"}</a>
          {es ? " y los " : " and "}
          <a href={"/crm/" + slug + "/terms"} target="_blank" rel="noopener" className="underline underline-offset-2">{es ? "Términos" : "Terms"}</a>.
        </span>
      </label>
    </div>
  );
}
