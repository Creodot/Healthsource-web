import type { Metadata, Viewport } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { SITE_NAME } from "@/lib/seo";
import { conditionGroups } from "@/lib/content";
import { assetPath } from "@/lib/site-url";

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "")),
  title: {
    default: "HealthSource Chiropractic – Your Trusted Local Chiropractor",
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Whether you’re seeking relief from back, neck, or joint pain, or simply aiming to live a healthier, pain-free life, HealthSource Chiropractic’s experienced team is here to help.",
  applicationName: SITE_NAME,
  icons: {
    icon: assetPath("/brand/healthsource-favicon-3-300x300.png"),
    apple: assetPath("/brand/healthsource-favicon-3-300x300.png"),
  },
  openGraph: { siteName: SITE_NAME, locale: "en_US", type: "website" },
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
  return (
    <html lang="en" className={interTight.variable}>
      <body>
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
