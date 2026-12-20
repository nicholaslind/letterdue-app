import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { acceptOffer, loadOffer } from "@/lib/billing";

export const Route = createFileRoute("/offer/$token")({
  component: OfferPage,
});

function OfferPage() {
  const { token } = Route.useParams();
  const [view, setView] = useState<Awaited<ReturnType<typeof loadOffer>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void loadOffer({ data: { token } })
      .then(setView)
      .catch(() => setView({ ok: false, error: "Couldn’t load that offer." }));
  }, [token]);

  const accept = () => {
    setBusy(true);
    setError("");
    void acceptOffer({ data: { token } })
      .then((r) => {
        if (!r.ok) {
          setError(r.error || "Couldn’t accept.");
          return;
        }
        setDone(r.invoiceNumber);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Couldn’t accept."))
      .finally(() => setBusy(false));
  };

  const offer = view && view.ok ? view : null;
  const kind = offer?.kind === "estimate" ? "estimate" : "bid";

  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-lg px-5 py-16 text-center">
        <p className="text-xs tracking-[0.2em] text-clay uppercase">Letterdue</p>
        {!view ? (
          <h1 className="mt-3 font-display text-4xl">Loading…</h1>
        ) : !offer ? (
          <>
            <h1 className="mt-3 font-display text-4xl">That offer isn’t here</h1>
            <p className="mt-3 text-sm text-muted">{!view.ok ? view.error : "Ask them to send it again."}</p>
          </>
        ) : done || offer.status === "accepted" ? (
          <>
            <h1 className="mt-3 font-display text-4xl">Accepted. Thank you.</h1>
            <p className="mt-3 text-sm text-muted">
              {offer.from} will send invoice {done || offer.invoiceNumber || ""} when they’re ready to collect. You can close this tab.
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-3 font-display text-4xl">
              {kind === "bid" ? "Bid" : "Estimate"} {offer.number}
            </h1>
            <p className="mt-3 text-sm text-muted">
              From {offer.from}
              {offer.jobName ? ` · ${offer.jobName}` : ""}
            </p>
            <p className="mt-8 font-display text-5xl tabular-nums">{offer.amount}</p>
            <p className="mt-3 text-sm text-muted">Valid until {offer.validUntil}. This is not a bill.</p>
            {error ? <p className="mt-4 text-sm text-clay">{error}</p> : null}
            <Button className="mt-8" disabled={busy} onClick={accept}>
              {busy ? "Accepting…" : kind === "bid" ? "Accept this bid" : "Accept this estimate"}
            </Button>
          </>
        )}
        <Link to="/" className="mt-8 inline-block text-sm text-clay underline">
          letterdue.com
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
