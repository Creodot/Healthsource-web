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
      <span className="arrow-link__text">{children}</span>
      <span className="arrow-link__icon" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 8h10M9 4l4 4-4 4" />
        </svg>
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
