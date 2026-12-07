import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  getPage,
  site,
  clinics,
  primaryServices,
  conditionGroups,
  pageImage,
  highlightList,
  faqFrom,
  stripHtml,
  pagesOfType,
  clinicsLite,
  serviceOptions,
  type Block,
  type Img,
} from "@/lib/content";
import { Pic } from "@/components/Pic";
import { HeroSearch } from "@/components/HeroSearch";
import { Cta } from "@/components/Cta";
import { FaqItem, ArrowLink } from "@/components/Faq";
import { absoluteSiteUrl, assetPath } from "@/lib/site-url";

export const metadata: Metadata = {
  title: { absolute: "HealthSource Chiropractic – Your Trusted Local Chiropractor" },
  description:
    "Explore modern chiropractic care and rehabilitation at HealthSource. Find a nearby clinic for personalized care, pain relief, and same-day appointments.",
  alternates: { canonical: assetPath("/") },
  openGraph: {
    title: "HealthSource Chiropractic | Modern Care, Close to Home",
    description: "Explore modern chiropractic care and rehabilitation, then find a HealthSource clinic near you.",
    url: absoluteSiteUrl("/"),
    siteName: "HealthSource Chiropractic",
    locale: "en_US",
    type: "website",
    images: [{ url: assetPath("/og/healthsource-home.jpg"), width: 1200, height: 630, alt: "HealthSource team member welcoming a patient at the clinic" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "HealthSource Chiropractic | Modern Care, Close to Home",
    description: "Explore modern chiropractic care and rehabilitation, then find a HealthSource clinic near you.",
    images: [{ url: assetPath("/og/healthsource-home.jpg"), alt: "HealthSource team member welcoming a patient at the clinic" }],
  },
};

const homeStructuredData = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${absoluteSiteUrl("/")}#webpage`,
  url: absoluteSiteUrl("/"),
  name: "HealthSource Chiropractic – Your Trusted Local Chiropractor",
  description: "Explore modern chiropractic care and rehabilitation at HealthSource. Find a nearby clinic for personalized care, pain relief, and same-day appointments.",
  inLanguage: "en-US",
  isPartOf: { "@id": `${absoluteSiteUrl("/")}#website` },
  about: { "@id": `${absoluteSiteUrl("/")}#organization` },
  primaryImageOfPage: {
    "@type": "ImageObject",
    url: absoluteSiteUrl("/og/healthsource-home.jpg"),
    width: 1200,
    height: 630,
    caption: "HealthSource team member welcoming a patient at the clinic",
  },
};

const home = getPage("/")!;
const B = home.blocks;
const imgs = B.flatMap((b) => (b.t === "img" ? [b] : b.t === "gallery" ? b.items : [])) as Img[];
const findImg = (needle: string) => imgs.find((i) => i.source?.includes(needle) && i.src.startsWith("/"));
const after = (pred: (b: Block) => boolean, offset = 1) => {
  const i = B.findIndex(pred);
  return i >= 0 ? B[i + offset] : undefined;
};
const text = (b: Block | undefined) => (b && b.t === "p" ? stripHtml(b.html) : "");

const heroImg: Img = { src: "/media/polished/clinic-hero.webp", w: 1672, h: 941, alt: "HealthSource team member welcoming a patient at the clinic" };
const features = ["Evaluation", "010-x-ray", "Calendar", "Medical-1"]
  .map((k) => {
    const im = findImg(k);
    const label = B.find((b, i) => b.t === "h" && B[i - 1] === im) as Extract<Block, { t: "h" }> | undefined;
    return im ? { img: im, label: (label?.text || im.alt).replace(/\+(\S)/g, "+ $1").replace(/([a-z])([A-Z])/g, "$1 $2") } : null;
  })
  .filter(Boolean) as { img: Img; label: string }[];

// The three "why choose" cards, led by their own figures (copy from the existing cards — no new claims).
type Proof = { fig: string; small?: string; words?: boolean; title: string; text: string };
const PROOF: Proof[] = [
  {
    fig: "25,000+",
    title: "Compassionate, quality + personalized care",
    text: "More than 25,000 patients have rated their experience with HealthSource 5-stars.",
  },
  {
    fig: "Laser Therapy + Spinal Decompression",
    words: true,
    title: "The most modern therapies for accelerated healing",
    text: "Scientifically-proven therapies that target the root cause of your pain and help aid in your body’s rehabilitation.",
  },
  { fig: "250+", small: "at 130+ locations", title: "Available to see you today", text: "Licensed chiropractors with same-day appointments." },
];

const ico = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
// line icons for the four "What to expect" items (evaluation, x-ray, same-day calendar, insurance card)
const EXPECT_ICONS = [
  ico(
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4.5V3h6v1.5" />
      <path d="m8.5 12.5 2.2 2.2 4.8-4.8" />
    </>,
  ),
  ico(
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M12 6.5v11M9 8.5h6M8.5 11.5h7M9 14.5h6" />
    </>,
  ),
  ico(
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
      <path d="m9 15 2 2 4-4" />
    </>,
  ),
  ico(
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="M3 10h18M7 14.5h4" />
    </>,
  ),
];

const svcHeading = B.find((b) => b.t === "h" && /State-Of-The-Art/i.test(b.text)) as Extract<Block, { t: "h" }>;
const taglines = new Map(
  B.flatMap((b, i) => (b.t === "h" && b.level === 4 && B[i + 1]?.t === "p" ? [[b.text, text(B[i + 1])] as const] : [])),
);
const services = primaryServices().map((s) => ({
  ...s,
  tagline: taglines.get(s.label) || "",
  image: s.page?.path === "/service/chiropractic-care/"
    ? { src: "/media/polished/chiropractic-care.png", w: 1122, h: 1402, alt: "HealthSource chiropractor caring for a patient" }
    : s.page?.path === "/service/progressive-rehab-functional-exercise/"
      ? { src: "/media/polished/progressive-rehab.png", w: 1536, h: 1024, alt: "Patient performing a foam-roller rehabilitation exercise" }
      : s.page?.path === "/service/laser-therapy/"
        ? { src: "/media/polished/laser-therapy.png", w: 1536, h: 1024, alt: "HealthSource laser therapy with protective eyewear" }
        : pageImage(s.page),
  highlights: highlightList(s.page, 6),
}));

const beyondH = B.find((b) => b.t === "h" && /services that go beyond/i.test(b.text));
const beyondP = text(after((b) => b === beyondH));
const serviceIndex = pagesOfType("service");
// the source lists these additional services as links right after the "Services That Go Beyond" heading
const beyondStart = B.indexOf(beyondH as Block);
const beyondEnd = B.findIndex((b, i) => i > beyondStart && b.t === "h");
const beyond = B.slice(beyondStart, beyondEnd > 0 ? beyondEnd : undefined)
  .flatMap((b) => (b.t === "cta" ? [{ label: b.label, href: b.href }] : b.t === "label" ? [{ label: b.text, href: "" }] : []))
  .map((x) => {
    if (x.href.startsWith("/")) return x;
    const key = x.label.toLowerCase().replace(/[^a-z]/g, "").slice(0, 10);
    return { label: x.label, href: serviceIndex.find((s) => s.title.toLowerCase().replace(/[^a-z]/g, "").includes(key))?.path || "" };
  })
  .filter((x) => x.href.startsWith("/"));

const planH = B.find((b) => b.t === "h" && /treatment plan for your unique needs/i.test(b.text)) as Extract<Block, { t: "h" }> | undefined;
const planP = text(after((b) => b === planH));
const offerPrice = text(B.find((b) => b.t === "p" && /^\$\d+/.test(stripHtml(b.html)))).replace(/\s*\*$/, "");

const states = new Set(clinics.map((c) => c.state)).size;

const STATS = [
  {
    num: "250+",
    title: "Licensed chiropractors",
    text: "Available to see you today — with same-day appointments at HealthSource clinics.",
    img: findImg("Frame-785") || heroImg,
  },
  {
    num: String(clinics.length),
    title: `Clinic locations in ${states} states`,
    text: "Every HealthSource location listed in the official clinic finder, each with its own team and hours.",
    img: findImg("cb14ec9e") || heroImg,
  },
  {
    num: "25,000+",
    title: "Five-star patient ratings",
    text: "More than 25,000 patients have rated their experience with HealthSource 5-stars.",
    img: findImg("OUW0028") || heroImg,
  },
];

const PHRASES = ["Live well.", "Move well.", "Be pain-free.", "Same-day appointments."];
const groups = conditionGroups();
const icons = [findImg("spine.svg"), findImg("LowerBackPain"), findImg("Exercise2")];
const homeFaq = [
  ...faqFrom(getPage("/service/chiropractic-care/")).slice(0, 3),
  ...faqFrom(getPage("/service/laser-therapy/")).slice(0, 1),
  ...faqFrom(getPage("/service/spinal-decompression/")).slice(1, 2),
  ...faqFrom(getPage("/service/progressive-rehab-functional-exercise/")).slice(3, 4),
];
const stories = site.reviews.filter((r) => r.text.length > 60).slice(0, 4);
const STORY_STYLES = ["", "story-card--dark", "story-card--light", ""];

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(homeStructuredData).replace(/</g, "\\u003c") }} />
      {/* ------------------------------------------------------------ HERO */}
      <section className="hero" aria-labelledby="hero-title" data-nav-theme="photo">
        <div className="hero__media">
          <Pic img={heroImg} fill priority sizes="(max-width: 767px) 230vw, (orientation: portrait) 160vw, 100vw" />
        </div>
        <div className="container hero__inner">
          <h1 id="hero-title" className="t-h0 hero__title rise" style={{ ["--d" as string]: "100ms" }}>
            Live Life. Pain-Free.
          </h1>
          <div className="hero__search rise" style={{ ["--d" as string]: "250ms" }}>
            <HeroSearch clinics={clinicsLite()} services={serviceOptions()} />
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- ABOUT (proof-led) */}
      <section className="section about-proof" aria-labelledby="about-title">
        <div className="container">
          <div className="about-proof__top">
            <div>
              <p className="t-label faint">About HealthSource</p>
              <h2 id="about-title" className="about-proof__title">
                Welcome to HealthSource — the most modern, <span>highest-quality</span> chiropractic care.
              </h2>
            </div>
            <p className="about-proof__lead">
              A technology-driven rehabilitation approach to pinpoint and treat the often-hidden causes of pain — with personalized treatment plans to help
              you find relief.
            </p>
          </div>
          <ol className="about-proof__list" aria-label="Why patients choose HealthSource">
            {PROOF.map((p) => (
              <li key={p.title}>
                <p className={`about-proof__fig${p.words ? " about-proof__fig--words" : ""}`}>
                  {p.fig}
                  {p.small && <small>{p.small}</small>}
                </p>
                <h3>{p.title}</h3>
                <p className="about-proof__text">{p.text}</p>
              </li>
            ))}
          </ol>
          <div className="about-proof__rail">
            <p>What to expect</p>
            <ul aria-label="What to expect">
              {features.map((f, i) => (
                <li key={f.label}>
                  <span className="about-proof__ico" aria-hidden="true">
                    {EXPECT_ICONS[i]}
                  </span>
                  {f.label}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- SERVICES */}
      <section className="on-dark" aria-labelledby="services-title">
        <div className="container services-intro">
          <div className="services-intro__head">
            <p className="t-label faint">Services</p>
            <h2 id="services-title" className="t-h2 balance">
              {/* non-breaking hyphens keep “State-Of-The-Art” on one line */}
              {svcHeading.text.replace(/With\s*State/i, "With State").replace(/-/g, "\u2011")}
            </h2>
            <p className="t-b1 muted pretty">
              Advanced solutions for lasting pain relief — using the latest advancements in technology to help you heal and reach your wellness goals.
            </p>
            <ArrowLink href="/service/">All services</ArrowLink>
          </div>
          <ol className="svc-index" aria-label="Our core services">
            {services.map((s, i) => (
              <li key={s.href}>
                <Link href={s.href} className="svc-index__link">
                  <span className="svc-index__num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="svc-index__body">
                    <span className="svc-index__title">{s.label}</span>
                    {(s.tagline || s.page?.subtitle) && <span className="svc-index__desc">{s.tagline || s.page?.subtitle}</span>}
                  </span>
                  <span className="svc-index__go" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
        <div className="svc-stack">
          {services.map((s, i) => (
            <article key={s.href} className="svc-card" aria-labelledby={`svc-${i}`}>
              <div className="container">
                <div className="svc-card__head">
                  <span className="svc-card__num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <div className="svc-card__titlebar">
                      <h3 id={`svc-${i}`} className="t-h2 svc-card__title">
                        {s.label}
                      </h3>
                      <div className="hero__buttons">
                        <Link href={s.href} className="btn btn--ghost">
                          Learn more<span className="sr-only"> about {s.label}</span>
                        </Link>
                        <Link href="/find-clinic/" className="btn btn--brand">
                          Book a Visit
                        </Link>
                      </div>
                    </div>
                    <p className="svc-card__desc">{s.tagline || s.page?.subtitle}</p>
                  </div>
                </div>
                {s.highlights.length > 1 && (
                  <div className="svc-card__head svc-card__includes">
                    <p className="t-label faint">Helps with</p>
                    <ul className="bullets">
                      {s.highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="svc-card__head">
                  <div />
                  <div className="svc-card__media">
                    <Pic img={s.image} fill sizes="(max-width: 991px) 100vw, 66vw" />
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
        {beyond.length > 0 && (
          <div className="container split section--tight">
            <p className="split__aside t-label faint">Services that go beyond</p>
            <div className="split__main">
              <p className="t-b1 muted-light pretty" style={{ maxWidth: 640 }}>
                {beyondP}
              </p>
              <ul className="pill-list" style={{ marginTop: 32 }}>
                {beyond.map((b) => (
                  <li key={b.href}>
                    <Link href={b.href}>{b.label}</Link>
                  </li>
                ))}
                <li>
                  <Link href="/service/">All services →</Link>
                </li>
              </ul>
              <p className="faint t-b3" style={{ marginTop: 20 }}>
                Services offered may vary by clinic location.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* ------------------------------------------------------------ INFO */}
      <section className="info" aria-label="HealthSource in numbers">
        <div className="container">
          {STATS.map((s) => (
            <div key={s.title} className="info__row">
              <p className="info__num">{s.num}</p>
              <div className="info__img">
                <Pic img={s.img} fill sizes="(max-width: 767px) 100vw, 640px" alt="" />
              </div>
              <div className="info__text">
                <h3 className="t-h4">{s.title}</h3>
                <p className="muted-light">{s.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------- STATEMENT */}
      <section className="statement on-dark" aria-labelledby="plan-title">
        <div className="container statement__grid">
          <div className="statement__aside">
            <div>
              <h2 id="plan-title" className="t-h2 balance">
                {planH?.text || "A Treatment Plan For Your Unique Needs"}
              </h2>
              <p className="muted-light pretty" style={{ marginTop: 32, maxWidth: 380 }}>
                {planP}
              </p>
            </div>
            <div className="statement__guide">
              <p>
                Need guidance?
                <br />
                Your local clinic is happy to help.
              </p>
              <div style={{ marginTop: 8 }}>
                <ArrowLink href="/find-clinic/">Find a Clinic</ArrowLink>
              </div>
            </div>
          </div>
          <ul className="statement__list">
            {PHRASES.map((p) => (
              <li key={p} className="t-h2">
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* -------------------------------------------------- PAIN + INJURIES */}
      <section className="section" aria-labelledby="pain-title">
        <div className="container bars">
          <div className="bars__intro">
            <h2 id="pain-title" className="t-h2 balance">
              Pain + Injuries We Treat
            </h2>
            <p className="muted pretty">
              From spine-related pain to workplace, sports and auto injuries, our chiropractors pinpoint and treat the often-hidden causes of pain and
              discomfort.
            </p>
            <div style={{ marginTop: 32 }}>
              <ArrowLink href="/pain-injuries/">All pain + injuries</ArrowLink>
            </div>
          </div>
          <div className="bars__cols">
            {groups.map((g, i) => (
              <div key={g.href} className="bar reveal">
                <div className="bar__body">
                  <div className="bar__top">
                    <Link href={g.href} className="t-h5">
                      {g.label}
                    </Link>
                    <span className="bar__count">{String(g.items.length).padStart(2, "0")}</span>
                  </div>
                  {icons[i] && <Pic img={icons[i]} sizes="40px" className="bar__icon" alt="" />}
                  <ul className="bar__links">
                    {g.items.map((it) => (
                      <li key={it.href}>
                        <Link href={it.href}>
                          {it.label} <span aria-hidden="true">→</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- STORIES */}
      <section className="section" style={{ paddingTop: 0 }} aria-labelledby="stories-title">
        <div className="container split" style={{ marginBottom: 80 }}>
          <p className="split__aside t-label faint">Testimonials</p>
          <div className="split__main">
            <h2 id="stories-title" className="t-h1">
              Patient Stories
            </h2>
            <p className="muted" style={{ marginTop: 40, maxWidth: 330 }}>
              In their own words — reviews shared by HealthSource patients on healthsourcechiro.com.
            </p>
          </div>
        </div>
        <div className="container">
          {stories.map((s, i) => {
            const [first, ...rest] = s.text.split(/(?<=[.!?])\s+/);
            return (
              <article key={s.name + i} className="stories__row">
                <div className="stories__meta">
                  <span className="t-label">Patient review</span>
                  <span className="faint">HealthSource Chiropractic</span>
                </div>
                <div className={`story-card ${STORY_STYLES[i]}`}>
                  <span className="story-card__mark" aria-hidden="true">
                    &ldquo;
                  </span>
                  <span className="story-card__initial" aria-hidden="true">
                    {s.name.charAt(0)}
                  </span>
                  <p className="story-card__name">
                    {s.name}
                    <br />
                    <span style={{ opacity: 0.7 }}>HealthSource patient</span>
                  </p>
                </div>
                <blockquote className="stories__quote">
                  <p className="t-h4" style={{ color: "inherit", fontSize: "var(--h4)", marginTop: 0 }}>
                    {first}
                  </p>
                  {rest.length > 0 && <p>{rest.join(" ")}</p>}
                </blockquote>
              </article>
            );
          })}
          <div style={{ paddingTop: 40, borderTop: "1px solid var(--dark-8)" }}>
            <ArrowLink href="/about-healthsource/testimonials/">See more reviews</ArrowLink>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- FAQ */}
      <section className="faq" aria-labelledby="faq-title">
        <div className="container faq__grid">
          <div className="faq__aside">
            {/* one sticky block: heading and contact move together and release at the section's end */}
            <div className="faq__aside-inner">
              <p className="t-label faint">FAQ</p>
              <h2 id="faq-title" className="t-h2 balance">
                Clear answers before your first visit
              </h2>
              <div className="faq__contact">
                <p>Have any other questions?</p>
                <ArrowLink href="/find-clinic/">Contact your local clinic</ArrowLink>
              </div>
            </div>
          </div>
          <div className="faq__list">
            {homeFaq.map((f) => (
              <FaqItem key={f.q} q={f.q} a={f.a} />
            ))}
          </div>
        </div>
      </section>

      <Cta offer={offerPrice ? { price: offerPrice, note: "Offer varies by location. Same-day appointments available." } : null} />
    </>
  );
}
