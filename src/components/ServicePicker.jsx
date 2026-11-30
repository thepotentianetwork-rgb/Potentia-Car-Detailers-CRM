import { dollars } from "../lib/addons.js";
import { useLang } from "../i18n/index.jsx";
import { serviceName, startingPriceNoteFor } from "../i18n/services.js";
import { formatDuration } from "../i18n/format.js";
import { groupedServices, useBranding } from "../tenants/branding.js";

// Pick any number of services (checkboxes). Order of picking is kept, so the
// first one ticked becomes the booking's main service.
// variant "public" uses the business's brand colors, "admin" the dashboard's.
export function ServicePicker({ services, selectedIds, onChange, priceText, variant = "public", className = "" }) {
  const { lang, t } = useLang();
  const branding = useBranding();
  if (!services?.length) return null;
  const toggle = (id) => onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  const row = variant === "admin"
    ? "flex items-start gap-2 text-[12px] text-[#C9CDD3] cursor-pointer"
    : "flex items-start gap-2.5 text-sm bg-[var(--brand-surface)] border border-[var(--brand-border)] rounded-lg px-3 py-2 cursor-pointer";
  const groups = groupedServices(services, branding, lang);
  return (
    <fieldset className={className}>
      <legend className={variant === "admin" ? "text-[11px] uppercase tracking-wide text-[#8B8F96] mb-1.5 block" : "text-[11px] uppercase tracking-wide text-[var(--brand-muted)] mb-1.5 block"}>
        {t("book.servicesLegend")}
      </legend>
      <div className={variant === "admin" ? "space-y-3" : "space-y-3"}>
        {groups.map((g) => (
          <div key={g.key || "default"} className={variant === "admin" ? "space-y-1" : "space-y-1.5"}>
            {g.label ? (
              <div className={variant === "admin"
                ? "text-[10px] uppercase tracking-wide text-[#8B8F96] pt-1"
                : "text-[11px] font-bold uppercase tracking-wide text-[var(--brand-muted)] px-0.5 pt-1"}>
                {g.label}
              </div>
            ) : null}
            {g.items.map((s) => {
              const note = startingPriceNoteFor(s, branding, lang);
              return (
                <label key={s.id} className={row}>
                  <input type="checkbox" checked={selectedIds.includes(s.id)} onChange={() => toggle(s.id)} className="mt-0.5" />
                  <span>
                    <span>
                      {serviceName(s, lang)} · {priceText ? priceText(s) : dollars(s.price_cents)} · {formatDuration(s.duration_min, lang)}
                      {s.active === false ? " (inactive)" : ""}
                    </span>
                    {note ? <span className={variant === "admin" ? "block text-[10px] text-[#8B8F96]" : "block text-[11px] text-[var(--brand-subtle)]"}>{note}</span> : null}
                  </span>
                </label>
              );
            })}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
