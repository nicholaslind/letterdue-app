import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFooter, SiteHeader } from "@/components/site-header";

export const Route = createFileRoute("/pay-failed")({
  component: PayFailedPage,
});

function PayFailedPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-lg px-5 py-16 text-center">
        <p className="text-xs tracking-[0.2em] text-clay uppercase">Letterdue</p>
        <h1 className="mt-3 font-display text-4xl">Payment didn’t go through.</h1>
        <p className="mt-3 text-sm text-muted">
          Nothing was charged. The invoice is still due. Try the pay link again, or use a different card.
        </p>
        <Link to="/" className="mt-8 inline-block text-sm text-clay underline">
          letterdue.com
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
