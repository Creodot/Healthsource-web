import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { clinics, clinicPhoto, getClinic, getPage, pagesOfType, DAY_LABEL, designWidth, truncate, type Clinic } from "@/lib/content";
import { PageHero } from "@/components/PageHero";
import { Pic } from "@/components/Pic";
import { Cta } from "@/components/Cta";
import { absoluteSiteUrl, assetPath, prefixInternalHtmlUrls } from "@/lib/site-url";

// Every valid slug is generated at build time; static hosts serve their 404 page for unknown slugs.
export const dynamicParams = false;

export function generateStaticParams() {
  return clinics.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/location/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = getClinic(slug);
  if (!c) return {};
  const page = getPage(c.path);
  const photo = clinicPhoto(c);
  const description = truncate(`Chiropractic care in ${c.city}, ${c.state}. ${c.phone ? `Call ${c.phone} or ` : ""}book online at HealthSource ${c.title}.`, 160);
  return {
    title: { absolute: `${c.title} Chiropractor | HealthSource` },
    description,
    alternates: { canonical: assetPath(c.path) },
    openGraph: {
      title: c.name,
      description,
      url: absoluteSiteUrl(c.path),
      siteName: "HealthSource Chiropractic",
      type: "website",
      images: [{ url: assetPath(photo?.src || "/og/healthsource-home.jpg"), width: photo?.w || 1200, height: photo?.h || 630, alt: photo?.alt || "HealthSource Chiropractic team member welcoming a patient" }],
    },
    twitter: {
      card: "summary_large_image",
      title: c.name,
      description,
      images: [{ url: assetPath(photo?.src || "/og/healthsource-home.jpg"), alt: photo?.alt || "HealthSource Chiropractic team member welcoming a patient" }],
    },
    other: page?.modified ? { "article:modified_time": page.modified } : {},
  };
}

function telHref(p: string) {
  return `tel:${p.replace(/[^\d+]/g, "")}`;
}

function jsonLd(c: Clinic) {
  const photo = clinicPhoto(c);
  const days: Record<string, string> = { Sun: "Sunday", Mo: "Monday", Tu: "Tuesday", Wed: "Wednesday", Th: "Thursday", Fri: "Friday", Sat: "Saturday" };
  const to24Hour = (hour: string, minute: string, period: string) =>
    `${String((Number(hour) % 12) + (period.toUpperCase() === "PM" ? 12 : 0)).padStart(2, "0")}:${minute}`;
  const openingHoursSpecification = c.hours.flatMap(({ day, closed, ranges }) => {
    if (closed || !days[day]) return [];
    return ranges.flatMap((range) => {
      const match = range.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)\s*–\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
      if (!match) return [];
      return [{
        "@type": "OpeningHoursSpecification",
        dayOfWeek: `https://schema.org/${days[day]}`,
        opens: to24Hour(match[1], match[2], match[3]),
        closes: to24Hour(match[4], match[5], match[6]),
      }];
    });
  });
  return {
    "@context": "https://schema.org",
    "@type": ["MedicalBusiness", "LocalBusiness"],
    "@id": `${absoluteSiteUrl(c.path)}#clinic`,
    name: c.name,
    url: absoluteSiteUrl(c.path),
    sameAs: c.details?.sameAs,
    telephone: c.phone,
    email: c.email || undefined,
    address: { "@type": "PostalAddress", streetAddress: [c.address, c.address2].filter(Boolean).join(", "), addressLocality: c.city, addressRegion: c.state, postalCode: c.zip, addressCountry: "US" },
    geo: { "@type": "GeoCoordinates", latitude: c.lat, longitude: c.lng },
    openingHoursSpecification: openingHoursSpecification.length ? openingHoursSpecification : undefined,
    image: photo ? absoluteSiteUrl(photo.src) : undefined,
  };
}

function breadcrumbLd(c: Clinic) {
  const trail = [
    { name: "Home", path: "/" },
    { name: "Find a Clinic", path: "/find-clinic/" },
    { name: c.title, path: c.path },
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: absoluteSiteUrl(t.path) })),
  };
}

export default async function ClinicPage({ params }: PageProps<"/location/[slug]">) {
  const { slug } = await params;
  const c = getClinic(slug);
  if (!c) notFound();
  const d = c.details;
  const services = pagesOfType("service");
  const svcLink = (name: string) => services.find((s) => s.title.toLowerCase().replace(/[^a-z]/g, "").startsWith(name.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12)))?.path;
  const hero = d?.photos.find((p) => p.src.startsWith("/") && designWidth(p) >= 800) || null;
  const nearby = clinics
    .filter((x) => x.slug !== c.slug && x.state === c.state)
    .map((x) => ({ x, d: Math.hypot(x.lat - c.lat, (x.lng - c.lng) * Math.cos((c.lat * Math.PI) / 180)) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 6)
    .map((n) => n.x);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLd(c), breadcrumbLd(c)]).replace(/</g, "\\u003c") }} />
      <PageHero
        eyebrow={`${c.stateFull} · Clinic`}
        title={c.name}
        lead={d?.welcome || `Your path to healing and wellness begins at HealthSource of ${c.title}.`}
        image={hero}
        crumbs={[{ name: "Home", href: "/" }, { name: "Find a Clinic", href: "/find-clinic/" }, { name: c.title }]}
      >
        <a className="btn btn--white btn--lg" href={c.appointmentUrl} target="_blank" rel="noopener noreferrer">
          Schedule Appointment <span aria-hidden="true">↗</span>
          <span className="sr-only">(opens the official HealthSource scheduler in a new tab)</span>
        </a>
        {c.phone && (
          <a className="btn btn--glass btn--lg" href={telHref(c.phone)}>
            Call {c.phone}
          </a>
        )}
      </PageHero>

      {/* Visit info */}
      <section className="section--tight container" aria-label="Clinic information">
        <div className="info-grid">
          <div className="info-box">
            <p className="t-label faint">Address</p>
            <address style={{ fontStyle: "normal" }} className="t-h5">
              {c.address}
              {c.address2 ? `, ${c.address2}` : ""}
              <br />
              {c.city}, {c.state} {c.zip}
            </address>
            <div className="cta-row">
              {c.directions && (
                <a className="btn btn--sm" href={c.directions} target="_blank" rel="noopener noreferrer">
                  Directions <span className="sr-only">(opens Google Maps in a new tab)</span>
                </a>
              )}
              <Link className="btn btn--sm btn--ghost" href="/find-clinic/">
                Change location
              </Link>
            </div>
            {c.phone && (
              <p>
                <a href={telHref(c.phone)} style={{ fontWeight: 600 }}>
                  {c.phone}
                </a>
                {c.email && (
                  <>
                    <br />
                    <a href={`mailto:${c.email}`} style={{ textDecoration: "underline" }}>
                      {c.email}
                    </a>
                  </>
                )}
              </p>
            )}
          </div>
          <div className="info-box info-box--dark on-dark">
            <p className="t-label faint">Hours</p>
            <ul className="hours">
              {c.hours.map((h) => (
                <li key={h.day}>
                  <span>{DAY_LABEL[h.day]}</span>
                  <span>{h.closed ? "Closed" : h.ranges.join(", ")}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="info-box info-box--brand">
            <p className="t-label" style={{ opacity: 0.8 }}>
              New Patient Offer
            </p>
            {d?.offerPrice ? (
              <>
                <p className="offer-price">
                  {d.offerPrice}
                  <a href="#disclosures" aria-label="See offer disclosures">
                    *
                  </a>
                </p>
                <p>{d.offerLabel || "Consult + Exam"} · Same Day Appointments Available</p>
              </>
            ) : (
              <p className="t-h5">Same Day Appointments Available</p>
            )}
            <p className="t-b3" style={{ opacity: 0.85 }}>
              *Exclusions may apply. See footer for additional details. Offer varies by location, check your local clinic for pricing details. By claiming this
              offer, you are agreeing to the{" "}
              <Link href="/terms-of-use/" style={{ textDecoration: "underline" }}>
                Terms of Use
              </Link>{" "}
              and{" "}
              <Link href="/privacy-policy/" style={{ textDecoration: "underline" }}>
                Privacy Policy
              </Link>
              .
            </p>
            <a className="btn btn--white" href={c.appointmentUrl} target="_blank" rel="noopener noreferrer" style={{ justifySelf: "start" }}>
              Claim offer — book online <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>

      {/* Team */}
      {d && (d.team.length > 0 || d.intro) && (
        <section className="section--tight container" aria-labelledby="team-title">
          <div className="section-body">
            <p className="t-label faint section-eyebrow">Meet the team</p>
            <h2 id="team-title" className="t-h2">
              Meet The Team
            </h2>
            {d.intro && <p className="prose pretty" style={{ marginTop: 24 }} dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(d.intro) }} />}
            {d.team.length > 0 && (
              <div className="team" style={{ marginTop: 40 }}>
                {d.team.map((t) => (
                  <article key={t.name} className="doctor">
                    <div className="doctor__photo">{t.photo && <Pic img={t.photo} fill sizes="(max-width: 767px) 100vw, 360px" />}</div>
                    <div className="doctor__body">
                      <h3 className="doctor__name">
                        {t.name}
                        {t.credential && <span className="t-b3 faint">, {t.credential}</span>}
                      </h3>
                      {t.education.length > 0 && (
                        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 4 }} className="t-b3">
                          {t.education.map((e) => (
                            <li key={e}>{e}</li>
                          ))}
                        </ul>
                      )}
                      {t.bio && (
                        <details>
                          <summary>Read bio</summary>
                          <p style={{ marginTop: 10 }}>{t.bio}</p>
                        </details>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Services */}
      {d && d.services.length > 0 && (
        <section className="on-dark section--tight" aria-labelledby="svc-title">
          <div className="container">
            <div className="section-body">
              <p className="t-label faint section-eyebrow">Services at this clinic</p>
              <h2 id="svc-title" className="t-h2 balance">
                Pain Relief With State-Of-The-Art Care
              </h2>
              <div className="tiles" style={{ marginTop: 40 }}>
                {d.services.map((s) => {
                  const href = svcLink(s.name);
                  const body = (
                    <>
                      <h3 className="t-h5">{s.name}</h3>
                      <p className="muted-light t-b3" style={{ fontSize: 15 }}>
                        {s.tagline}
                      </p>
                      {s.description && (
                        <p className="t-b3" style={{ color: "var(--light-64)", lineHeight: 1.45 }}>
                          {s.description}
                        </p>
                      )}
                    </>
                  );
                  return href ? (
                    <Link key={s.name} href={href} className="info-box info-box--dark" style={{ background: "var(--lift-dark)" }}>
                      {body}
                    </Link>
                  ) : (
                    <div key={s.name} className="info-box info-box--dark">
                      {body}
                    </div>
                  );
                })}
              </div>
              {d.additional.length > 0 && (
                <div style={{ marginTop: 56 }}>
                  <h3 className="t-h4">Services That Go Beyond</h3>
                  {d.beyondIntro && (
                    <p className="muted-light pretty" style={{ marginTop: 16, maxWidth: 720, lineHeight: 1.45 }}>
                      {d.beyondIntro}
                    </p>
                  )}
                  <div className="faq-inline" style={{ marginTop: 24, borderColor: "var(--light-16)" }}>
                    {d.additional.map((a) => (
                      <details key={a.name} className="faq-item" style={{ borderColor: "var(--light-16)" }}>
                        <summary style={{ padding: "22px 0", fontSize: 22 }}>
                          <span>{a.name}</span>
                          <span className="faq-item__icon" aria-hidden="true" />
                        </summary>
                        <div className="faq-item__answer" style={{ padding: "0 0 22px", color: "var(--light-64)" }}>
                          {a.description}
                          {svcLink(a.name) && (
                            <>
                              {" "}
                              <Link href={svcLink(a.name)!} style={{ color: "#fff" }}>
                                Learn more →
                              </Link>
                            </>
                          )}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              )}
              <p className="faint t-b3" style={{ marginTop: 24 }}>
                Services offered may vary by clinic location.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Clinic photos */}
      {d && d.photos.filter((p) => p.src.startsWith("/")).length > 1 && (
        <section className="section--tight container" aria-label="Clinic photos">
          <div className="gallery" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
            {d.photos
              .filter((p) => p.src.startsWith("/"))
              .slice(0, 8)
              .map((p) => (
                <figure key={p.src}>
                  <Pic img={p} fill sizes="(max-width: 767px) 100vw, 360px" />
                </figure>
              ))}
          </div>
        </section>
      )}

      {/* Reviews */}
      {d && d.reviews.length > 0 && (
        <section className="section--tight container" aria-labelledby="rev-title">
          <div className="section-body">
            <p className="t-label faint section-eyebrow">Patient reviews</p>
            <h2 id="rev-title" className="t-h2">
              {d.reviewHeadline || "What patients say"}
            </h2>
            <div className="quotes prose" style={{ maxWidth: "none" }}>
              {d.reviews.slice(0, 8).map((r, i) => (
                <blockquote key={i} className="quote">
                  {r.rating && (
                    <span className="quote__stars" aria-label={`${r.rating} out of 5 stars`}>
                      {"★".repeat(r.rating)}
                    </span>
                  )}
                  <p>&ldquo;{r.text}&rdquo;</p>
                  <cite>
                    — {r.name}
                    {r.source ? ` · ${r.source}` : ""}
                  </cite>
                </blockquote>
              ))}
            </div>
            {d.reviewLinks.length > 0 && (
              <div className="cta-row" style={{ marginTop: 8 }}>
                {d.reviewLinks.map((l) => (
                  <a key={l.href} className="btn btn--sm btn--ghost" href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label} <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {nearby.length > 0 && (
        <section className="section--tight container" aria-labelledby="nearby-title">
          <div className="section-body">
            <p className="t-label faint section-eyebrow">Nearby</p>
            <h2 id="nearby-title" className="t-h4">
              Other HealthSource clinics in {c.stateFull}
            </h2>
            <ul className="pill-list" style={{ marginTop: 20 }}>
              {nearby.map((n) => (
                <li key={n.slug}>
                  <Link href={n.path}>{n.title}</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <div className="container" style={{ paddingBottom: 48 }}>
        {!c.crawled && <p className="source-note">Clinic page could not be crawled; details shown come from the official clinic finder data.</p>}
      </div>
      <Cta />
    </>
  );
}
