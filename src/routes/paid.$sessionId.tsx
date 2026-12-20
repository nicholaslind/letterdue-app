import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { confirmInvoicePay } from "@/lib/billing";

export const Route = createFileRoute("/paid/$sessionId")({
  component: PaidSessionPage,
});

function PaidSessionPage() {
  const { sessionId } = Route.useParams();
  useEffect(() => {
    if (!sessionId) return;
    void confirmInvoicePay({ data: { sessionId } }).catch(() => undefined);
  }, [sessionId]);

  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-lg px-5 py-16 text-center">
        <p className="text-xs tracking-[0.2em] text-clay uppercase">Letterdue</p>
        <h1 className="mt-3 font-display text-4xl">Paid. Thank you.</h1>
        <p className="mt-3 text-sm text-muted">
          The invoice is marked paid on their Letterdue desk. You can close this tab.
        </p>
        <Link to="/" className="mt-8 inline-block text-sm text-clay underline">
          letterdue.com
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
