import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { SiteFooter, SiteHeader } from "@/components/site-header";

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 py-12 sm:px-8">
        <Wordmark />
        <h1 className="mt-3 font-display text-4xl tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {updated}</p>
        <div className="legal-copy mt-10 space-y-8 text-[15px] leading-relaxed text-ink-soft">{children}</div>
        <p className="mt-12 text-sm text-muted">
          Questions:{" "}
          <a className="text-clay underline" href="mailto:hello@letterdue.com">
            hello@letterdue.com
          </a>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}

export function LegalH({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-2xl tracking-tight text-ink">{children}</h2>;
}

export function LegalP({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

export function LegalA({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith("/")) {
    return (
      <Link to={href} className="text-clay underline">
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className="text-clay underline" rel="noreferrer">
      {children}
    </a>
  );
}
