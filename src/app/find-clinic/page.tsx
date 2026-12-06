import type { Metadata } from "next";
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
      <Suspense fallback={<p className="container muted" style={{ paddingBlock: 40 }}>Loading clinic finder…</p>}>
        <ClinicFinder clinics={clinicsLite()} services={serviceOptions()} />
      </Suspense>
    </div>
  );
}
