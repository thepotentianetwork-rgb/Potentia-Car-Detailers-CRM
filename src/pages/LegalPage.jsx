import { Link, useParams } from "react-router-dom";
import { useTenant } from "../context/TenantContext.jsx";
import { useBranding, brandingStyle, useTenantDocument } from "../tenants/branding.js";
import { LanguageProvider, useLang } from "../i18n/index.jsx";

// Tenant-aware Privacy Policy and SMS Terms for customer booking pages
// (Dec 12, 2026, A2P 10DLC texting compliance). Routes:
//   /crm/:tenantSlug/privacy   /crm/:tenantSlug/terms
// Copy details come from branding.legal (src/tenants/<slug>.js). A shop
// without a legal block gets a generic version from its name and public
// contact info. Street addresses are never printed here (Juan's rule: city only).

const UPDATED = { en: "December 12, 2026", es: "12 de diciembre de 2026" };

function legalFor(branding, businessName, lang) {
  const l = branding.legal || {};
  const es = lang === "es" && l.es ? l.es : null;
  const c = branding.contact || {};
  return {
    name: businessName,
    location: (es && es.location) || l.location || "",
    purposes: (es && es.smsPurposes) || l.smsPurposes || (lang === "es"
      ? "confirmaciones de citas, recordatorios y actualizaciones"
      : "appointment confirmations, reminders and updates"),
    phone: c.phone || "",
    email: c.email || "",
  };
}

function Contact({ L }) {
  return (
    <p>{L.name}{L.location ? <><br />{L.location}</> : null}{L.phone ? <><br />{L.phone}</> : null}{L.email ? <><br />{L.email}</> : null}</p>
  );
}

function Privacy({ L, lang, slug }) {
  const help = [L.phone, L.email].filter(Boolean).join(" / ");
  const where = L.location ? " (" + L.location + ")" : "";
  if (lang === "es") {
    return (
      <>
        <h2>Quiénes somos</h2>
        <p>Esta política de privacidad describe cómo {L.name}{where} maneja la información que compartes al reservar un servicio en esta página.</p>
        <h2>Información que recopilamos</h2>
        <p>Al reservar, pedimos tu nombre, número de teléfono móvil, correo electrónico (opcional), código postal (opcional), los datos de tu vehículo y los detalles del servicio. La usamos para programar, confirmar y dar seguimiento a tu cita, y para comunicarnos contigo sobre tu reserva.</p>
        <h2>Mensajes de texto (SMS)</h2>
        <p>Si aceptas, {L.name} envía mensajes de texto como {L.purposes}. La frecuencia de los mensajes varía. Pueden aplicar tarifas de mensajes y datos. Responde STOP para cancelar o HELP para ayuda. Aceptar recibir mensajes de texto no es condición para comprar. {L.name} no vende ni comparte números de teléfono móvil, datos de suscripción a SMS ni consentimientos con terceros o afiliados para fines de mercadeo o promoción.</p>
        <p>Los mensajes de texto son opcionales. Puedes reservar sin aceptar recibirlos.</p>
        <h2>Cómo compartimos la información</h2>
        <p>No vendemos tu información personal. Usamos proveedores de servicios solo cuando es necesario para operar nuestro sistema de reservas y comunicaciones, y solo pueden usar tu información para prestarnos esos servicios.</p>
        <h2>Tus opciones</h2>
        <p>Puedes dejar de recibir mensajes de texto en cualquier momento respondiendo STOP.{help ? " Para actualizar o eliminar tus datos, contáctanos: " + help + "." : ""}</p>
        <h2>Contacto</h2>
        <Contact L={L} />
        <p>Consulta también nuestros <Link to={"/crm/" + slug + "/terms"}>Términos de SMS</Link>.</p>
      </>
    );
  }
  return (
    <>
      <h2>Who we are</h2>
      <p>This privacy policy describes how {L.name}{where} handles information you share when you book a service on this page.</p>
      <h2>Information we collect</h2>
      <p>When you book, we ask for your name, mobile phone number, email address (optional), ZIP code (optional), your vehicle details and your service details. We use this information to schedule, confirm and follow up on your appointment, and to contact you about your booking.</p>
      <h2>Text messaging (SMS)</h2>
      <p>If you opt in, {L.name} sends text messages such as {L.purposes}. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Consent to receive texts is not a condition of purchase. {L.name} does not sell or share mobile numbers, SMS opt-in data or consent with third parties or affiliates for marketing or promotional purposes.</p>
      <p>Texting is optional. You can book without agreeing to receive texts.</p>
      <h2>How we share information</h2>
      <p>We do not sell your personal information. We use service providers only as needed to run our booking system and communications, and they may use your information only to provide those services to us.</p>
      <h2>Your choices</h2>
      <p>You can opt out of text messages at any time by replying STOP.{help ? " To ask us to update or delete your details, contact us at " + help + "." : ""}</p>
      <h2>Contact</h2>
      <Contact L={L} />
      <p>See also our <Link to={"/crm/" + slug + "/terms"}>SMS Terms</Link>.</p>
    </>
  );
}

function Terms({ L, lang, slug }) {
  if (lang === "es") {
    const help = [L.phone, L.email].filter(Boolean).join(" o ");
    return (
      <>
        <h2>Términos de SMS</h2>
        <p><strong>Términos de SMS.</strong> Programa: {L.name}. Al aceptar, aceptas recibir mensajes de texto de {L.name} sobre {L.purposes}. La frecuencia de los mensajes varía. Pueden aplicar tarifas de mensajes y datos. Responde STOP para cancelar, HELP para ayuda.{help ? " Para ayuda, contacta a " + help + "." : ""} Las compañías telefónicas no son responsables por mensajes retrasados o no entregados. Consulta nuestra <Link to={"/crm/" + slug + "/privacy"}>Política de Privacidad</Link>.</p>
        <p>Aceptar es opcional y no es condición para comprar. El consentimiento para recibir mensajes de texto no se transfiere a ningún otro negocio.</p>
        <h2>Reservas</h2>
        <p>Enviar una solicitud de reserva no confirma la cita hasta que {L.name} la confirme.</p>
        <h2>Contacto</h2>
        <Contact L={L} />
      </>
    );
  }
  const help = [L.phone, L.email].filter(Boolean).join(" or ");
  return (
    <>
      <h2>SMS Terms</h2>
      <p><strong>SMS Terms.</strong> Program: {L.name}. By opting in you agree to receive text messages from {L.name} about {L.purposes}. Message frequency varies. Message and data rates may apply. Reply STOP to opt out, HELP for help.{help ? " For help contact " + help + "." : ""} Mobile carriers are not liable for delayed or undelivered messages. See our <Link to={"/crm/" + slug + "/privacy"}>Privacy Policy</Link>.</p>
      <p>Opting in is optional and is not a condition of purchase. Consent to receive texts is not transferred to any other business.</p>
      <h2>Bookings</h2>
      <p>Submitting a booking request does not confirm the appointment until {L.name} confirms it.</p>
      <h2>Contact</h2>
      <Contact L={L} />
    </>
  );
}

export function LegalPage({ kind }) {
  const { tenant } = useTenant();
  const branding = useBranding();
  return (
    <LanguageProvider slug={tenant.slug} enabled={!!branding.languageToggle}>
      <LegalBody kind={kind} />
    </LanguageProvider>
  );
}

function LegalBody({ kind }) {
  const { tenantSlug } = useParams();
  const { tenant, config } = useTenant();
  const branding = useBranding();
  const { lang, setLang } = useLang();
  useTenantDocument(branding, tenant.name);
  const L = legalFor(branding, config.businessName, lang);
  const es = lang === "es";
  const title = kind === "privacy" ? (es ? "Política de Privacidad" : "Privacy Policy") : (es ? "Términos de SMS" : "SMS Terms & Terms of Use");
  const linkCls = "underline underline-offset-2 hover:text-[var(--brand-text)]";
  return (
    <div style={brandingStyle(branding)} className="min-h-screen bg-[var(--brand-bg)] text-[var(--brand-text)] flex flex-col" data-testid={"legal-" + kind}>
      <header className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[var(--brand-border)]">
        <Link to={"/crm/" + tenantSlug + "/portal"} className="flex items-center gap-3 min-w-0">
          {branding.logo?.src && <img src={branding.logo.src} alt={branding.logo.alt || config.businessName} className="h-10 w-auto" />}
          <span className="text-sm font-semibold truncate">{config.businessName}</span>
        </Link>
        <div className="flex items-center gap-4 text-[12px] text-[var(--brand-muted)]">
          {branding.languageToggle && (
            <button type="button" onClick={() => setLang(es ? "en" : "es")} className={linkCls}>{es ? "English" : "Español"}</button>
          )}
          <Link to={"/crm/" + tenantSlug + "/portal"} className={linkCls}>{es ? "← Reservar" : "← Back to booking"}</Link>
        </div>
      </header>
      <main className="flex-1 w-full max-w-2xl mx-auto px-5 py-8 [&_h2]:text-[15px] [&_h2]:font-bold [&_h2]:mt-7 [&_h2]:mb-2 [&_p]:text-[14px] [&_p]:leading-relaxed [&_p]:mb-3 [&_p]:text-[var(--brand-soft)] [&_a]:underline [&_a]:underline-offset-2">
        <h1 style={{ fontFamily: "var(--brand-font-heading)" }} className="text-2xl font-extrabold mb-1">{title}</h1>
        <p className="!text-[12px] !text-[var(--brand-muted)]">{es ? "Última actualización" : "Last updated"}: {UPDATED[es ? "es" : "en"]}</p>
        {kind === "privacy" ? <Privacy L={L} lang={lang} slug={tenantSlug} /> : <Terms L={L} lang={lang} slug={tenantSlug} />}
      </main>
      <footer className="border-t border-[var(--brand-border)] px-5 py-5 text-center text-[12px] text-[var(--brand-muted)] flex flex-wrap justify-center gap-x-5 gap-y-2">
        <Link to={"/crm/" + tenantSlug + "/portal"} className={linkCls}>{es ? "Inicio" : "Home"}</Link>
        <Link to={"/crm/" + tenantSlug + "/privacy"} className={linkCls}>{es ? "Política de Privacidad" : "Privacy Policy"}</Link>
        <Link to={"/crm/" + tenantSlug + "/terms"} className={linkCls}>{es ? "Términos" : "Terms"}</Link>
      </footer>
    </div>
  );
}
