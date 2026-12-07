import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getPage, clinics, clinicsLite, serviceOptions } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { ClinicFinder } from "@/components/ClinicFinder";

const page = getPage("/find-clinic/")!;
const states = new Set(clinics.map((c) => c.state)).size;

export const metadata: Metadata = pageMetadata(
  { ...page, title: "Find a Clinic" },
  { title: "Find a HealthSource Clinic Near You", description: `Search ${clinics.length} HealthSource Chiropractic clinics across ${states} states by city, state, ZIP code or your current location.` },
);

export default function FindClinicPage() {
  return (
    <div className="finder-page">
      <Suspense fallback={
        <section className="container" aria-labelledby="clinic-finder-title" style={{ paddingBlock: 48 }}>
          <h1 id="clinic-finder-title" className="t-h2">Find a HealthSource Clinic Near You</h1>
          <p className="muted" style={{ marginTop: 12 }}>Search {clinics.length} clinics by city, state, or ZIP code, or browse the complete clinic directory.</p>
          <Link className="arrow-link" href="/sitemap/" style={{ marginTop: 20 }}>Browse all clinic locations <span aria-hidden="true">→</span></Link>
        </section>
      }>
        <ClinicFinder clinics={clinicsLite()} services={serviceOptions()} />
      </Suspense>
    </div>
  );
}
