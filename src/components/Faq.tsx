import Link from "next/link";
import { prefixInternalHtmlUrls } from "@/lib/site-url";

/** Native <details> accordion: keyboard and screen-reader accessible without JS. */
export function FaqItem({ q, a, open }: { q: string; a: string; open?: boolean }) {
  return (
    <details className="faq-item" open={open}>
      <summary>
        <span>{q}</span>
        <span className="faq-item__icon" aria-hidden="true" />
      </summary>
      <div className="faq-item__answer" dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(a) }} />
    </details>
  );
}

export function ArrowLink({ href, children }: { href: string; children: React.ReactNode }) {
  const inner = (
    <>
      {children}
      <span className="arrow-link__icon" aria-hidden="true">
        →
      </span>
    </>
  );
  if (href.startsWith("/"))
    return (
      <Link href={href} className="arrow-link">
        {inner}
      </Link>
    );
  return (
    <a href={href} className="arrow-link" target="_blank" rel="noopener noreferrer">
      {inner}
    </a>
  );
}
