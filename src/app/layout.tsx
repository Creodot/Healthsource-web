import type { Metadata, Viewport } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { SITE_NAME } from "@/lib/seo";
import { conditionGroups, site } from "@/lib/content";
import { INDEXABLE, absoluteSiteUrl, assetPath } from "@/lib/site-url";
import { DEFAULT_SOCIAL_IMAGE } from "@/lib/seo";

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "")),
  title: {
    default: "Chiropractic Care and Clinics | HealthSource",
    template: "%s | HealthSource",
  },
  description:
    "Explore modern chiropractic care and rehabilitation at HealthSource. Find a nearby clinic for personalized care, pain relief, and same-day appointments.",
  applicationName: SITE_NAME,
  category: "Health and wellness",
  creator: SITE_NAME,
  publisher: SITE_NAME,
  referrer: "strict-origin-when-cross-origin",
  robots: {
    index: INDEXABLE,
    follow: true,
    googleBot: {
      index: INDEXABLE,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: assetPath("/brand/healthsource-favicon-3-300x300.png"),
    apple: assetPath("/brand/healthsource-favicon-3-300x300.png"),
  },
  openGraph: {
    title: "HealthSource Chiropractic – Modern Chiropractic Care",
    description:
      "Explore modern chiropractic care, rehabilitation services, and find a HealthSource clinic near you.",
    url: absoluteSiteUrl("/"),
    siteName: SITE_NAME,
    locale: "en_US",
    type: "website",
    images: [
      {
        url: assetPath(DEFAULT_SOCIAL_IMAGE),
        width: 1200,
        height: 630,
        alt: "HealthSource team member welcoming a patient at the clinic",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "HealthSource Chiropractic – Modern Chiropractic Care",
    description:
      "Explore modern chiropractic care, rehabilitation services, and find a HealthSource clinic near you.",
    images: [{ url: assetPath(DEFAULT_SOCIAL_IMAGE), alt: "HealthSource Chiropractic team member welcoming a patient" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

const SECONDARY = [
  { label: "Our Process", href: "/about-healthsource/our-process/" },
  { label: "Testimonials", href: "/about-healthsource/testimonials/" },
  { label: "Products", href: "/products/" },
  { label: "Payment Assistance", href: "/payment-assistance/" },
  { label: "Franchise Opportunities", href: "/franchise/" },
  { label: "Patient Portal", href: "https://patient.healthsourcechiro.com/account/login", external: true },
  { label: "Careers", href: "https://healthsourcecareers.com/", external: true },
];

const PAIN_GROUPS = conditionGroups().map((g) => ({ label: g.label, href: g.href, items: g.items }));

export default function RootLayout({ children }: LayoutProps<"/">) {
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${absoluteSiteUrl("/")}#organization`,
      name: SITE_NAME,
      url: absoluteSiteUrl("/"),
      logo: absoluteSiteUrl("/brand/HealthSource-Logo-full.svg"),
      sameAs: site.social.map((item) => item.href).filter((href) => /^https:\/\//.test(href)),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${absoluteSiteUrl("/")}#website`,
      name: SITE_NAME,
      url: absoluteSiteUrl("/"),
      inLanguage: "en-US",
      publisher: { "@id": `${absoluteSiteUrl("/")}#organization` },
    },
  ];

  return (
    <html lang="en" className={interTight.variable}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header secondary={SECONDARY} painGroups={PAIN_GROUPS} />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
