import Link from "next/link";
import { site, clinics } from "@/lib/content";
import { PHONE } from "@/lib/contact";
import { BrandLogo } from "./Header";
import { prefixInternalHtmlUrls } from "@/lib/site-url";

const LEGAL = ["Good Faith Estimate", "HIPAA Notice", "Privacy Policy", "Terms of Use", "Accessibility Statement", "Sitemap"];

type FLink = { label: string; href: string };

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  if (href.startsWith("/")) return <Link href={href}>{children}</Link>;
  const external = href.startsWith("http");
  return (
    <a href={href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>
      {children}
      {external && <span className="sr-only"> (opens in a new tab)</span>}
    </a>
  );
}

function Col({ title, links }: { title: string; links: FLink[] }) {
  return (
    <div className="footer__col">
      <h3>{title}</h3>
      <ul>
        {links.map((l) => (
          <li key={l.href}>
            <FooterLink href={l.href}>{l.label}</FooterLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  const legal = LEGAL.map((l) => site.footerLinks.find((f) => f.label === l)).filter(Boolean) as FLink[];
  const email = site.footerLinks.find((f) => f.href.startsWith("mailto:"));
  const careers = site.footerLinks.find((f) => f.label === "Careers");
  const states = new Set(clinics.map((c) => c.state)).size;

  const patients: FLink[] = [
    { label: "Find your local clinic", href: "/find-clinic/" },
    { label: "Schedule an appointment", href: "/schedule-appointment/" },
    { label: "Patient Portal", href: "https://patient.healthsourcechiro.com/account/login" },
    { label: "Payment Assistance", href: "/payment-assistance/" },
  ];
  const explore: FLink[] = [
    { label: "Pain + Injuries", href: "/pain-injuries/" },
    { label: "Services", href: "/service/" },
    { label: "About HealthSource", href: "/about-healthsource/" },
    { label: "Testimonials", href: "/about-healthsource/testimonials/" },
    { label: "Healthy Living blog", href: "/blog/" },
    { label: "Products", href: "/products/" },
  ];
  const connect: FLink[] = [
    ...site.social.map((s) => ({ label: s.label, href: s.href })),
    { label: "Franchise", href: "/franchise/" },
    ...(careers ? [{ label: "Careers", href: careers.href }] : []),
  ];

  return (
    <footer className="footer" aria-labelledby="footer-title">
      <div className="container">
        <div className="footer__main">
          <div className="footer__brand">
            <Link href="/" className="footer__logo" aria-label="HealthSource home">
              <BrandLogo size="sm" />
            </Link>
            <h2 id="footer-title" className="footer__tagline balance">
              America&rsquo;s Chiropractor. Live Life. Pain-Free.
            </h2>
            <p className="footer__about pretty">
              Modern chiropractic care, Progressive Rehab® and technology-driven therapies at {clinics.length} clinic locations across {states}{" "}
              states.
            </p>
            <div className="footer__actions">
              <Link href="/find-clinic/" className="btn btn--brand">
                Find a Clinic
              </Link>
              <a href={PHONE.href} className="footer__phone">
                <span className="sr-only">Call </span>
                {PHONE.display}
              </a>
            </div>
            {email && (
              <a href={email.href} className="footer__email">
                {email.label}
              </a>
            )}
          </div>
          <nav className="footer__nav" aria-label="Footer">
            <Col title="Patients" links={patients} />
            <Col title="Explore" links={explore} />
            <Col title="Connect" links={connect} />
            <Col title="Legal" links={legal} />
          </nav>
        </div>

        <div className="footer__legal" id="disclosures">
          <h3 className="t-label">Offer disclosures</h3>
          <p dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(site.disclaimerHtml) }} />
        </div>
        <p className="footer__copy">© HealthSource America&rsquo;s Chiropractor. All Rights Reserved.</p>
      </div>
      <div className="footer__wordmark" aria-hidden="true">
        Health<b>Source</b>
      </div>
    </footer>
  );
}
