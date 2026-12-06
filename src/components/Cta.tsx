import { clinics } from "@/lib/content";
import { CtaTile } from "./CtaTile";

/** Warm-gradient closing CTA: short headline (and the new-patient offer when supplied) above two full-width action tiles. */
export function Cta({
  title = "Ready to live life pain-free?",
  text = "Your local HealthSource chiropractor is with you every step of the way — from the first visit to feeling like yourself again.",
  offer,
}: {
  title?: string;
  text?: string;
  offer?: { price: string; note: string } | null;
}) {
  return (
    <section className="cta" aria-labelledby="cta-title" data-nav-theme="gradient">
      <div className={`container cta__head${offer ? " cta__head--offer" : ""}`}>
        <div className="cta__intro">
          <h2 id="cta-title" className="t-h1 cta__title balance">
            {title}
          </h2>
          <p className="cta__text pretty">{text}</p>
        </div>
        {offer && (
          <div className="cta__offer">
            <p className="t-label">New patient offer</p>
            <p className="cta__price">
              <span className="cta__from">from</span> {offer.price}
              <a href="#disclosures" className="cta__star" aria-label="See offer disclosures">
                *
              </a>
            </p>
            <p className="cta__note">{offer.note}</p>
            <a href="#disclosures" className="cta__terms">
              Offer terms + eligibility
            </a>
          </div>
        )}
      </div>
      <div className="cta__tiles">
        <CtaTile href="/find-clinic/">
          <span className="t-h4">Find a Clinic</span>
          <p>Search {clinics.length} HealthSource locations by city, state or ZIP code — or use your current location.</p>
          <span className="cta-tile__go" aria-hidden="true">
            →
          </span>
        </CtaTile>
        <CtaTile href="/schedule-appointment/">
          <span className="t-h4">Schedule an Appointment</span>
          <p>Choose your clinic, then book through HealthSource&rsquo;s official online scheduler. Same-day appointments available.</p>
          <span className="cta-tile__go" aria-hidden="true">
            →
          </span>
        </CtaTile>
      </div>
    </section>
  );
}
