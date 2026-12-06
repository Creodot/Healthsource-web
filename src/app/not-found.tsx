import Link from "next/link";
import { PageHero } from "@/components/PageHero";

export default function NotFound() {
  return (
    <PageHero eyebrow="404" title="We couldn’t find that page." lead="The page may have moved during the migration. Try one of these instead.">
      <Link href="/" className="btn btn--white btn--lg">
        Back to home
      </Link>
      <Link href="/find-clinic/" className="btn btn--glass btn--lg">
        Find a Clinic
      </Link>
      <Link href="/sitemap/" className="btn btn--glass btn--lg">
        Sitemap
      </Link>
    </PageHero>
  );
}
