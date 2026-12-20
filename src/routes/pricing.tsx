import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { confirmCheckout, startCheckout } from "@/lib/billing";
import { PLAN_TIERS } from "@/lib/plans";
import { useLetterdue } from "@/lib/store";

export const Route = createFileRoute("/pricing")({
  validateSearch: z.object({
    checkout: z.enum(["success", "cancel"]).optional(),
    session_id: z.string().optional(),
  }),
  component: PricingPage,
  head: () => ({
    meta: [
      { title: "Pricing | Letterdue" },
      { name: "description", content: "Desk is free. Pro is $79/year. Studio is five seats. No cut of the invoice." },
    ],
  }),
});

function PricingPage() {
  const isPro = useLetterdue((s) => s.settings.isPro);
  const hasHydrated = useLetterdue((s) => s.hasHydrated);
  const patchSettings = useLetterdue((s) => s.patchSettings);
  const { checkout, session_id } = Route.useSearch();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!hasHydrated) return;
    if (checkout === "cancel") {
      toast("Checkout closed. Nothing was charged.");
      void navigate({ to: "/pricing", search: {}, replace: true });
      return;
    }
    if (checkout !== "success" || !session_id) return;
    void confirmCheckout({ data: { sessionId: session_id } }).then((result) => {
      if (result.paid) {
        if (result.email) patchSettings({ email: result.email });
        void navigate({ to: "/login", search: { mode: "create", email: result.email || undefined }, replace: true });
      } else toast.error("Payment didn’t complete.");
    });
  }, [checkout, session_id, hasHydrated, navigate, patchSettings]);

  const pay = async (plan: "year" | "month" | "studio_year" | "studio_month") => {
    setBusy(plan);
    try {
      const { url } = await startCheckout({ data: { plan, origin: window.location.origin } });
      window.location.assign(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open Stripe.");
      setBusy(null);
    }
  };

  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
        <p className="text-xs font-medium tracking-[0.22em] text-navy uppercase">Pricing</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight sm:text-5xl">No trial. No trap.</h1>
        <p className="mt-2 max-w-xl text-ink-soft">
          The desk is free. Pro is one person. Studio is five seats. Stripe’s card fee is Stripe’s — we don’t take a cut
          of the invoice.
        </p>
        <div className="mt-6 grid items-stretch gap-4 lg:grid-cols-3">
          <Plan
            name={PLAN_TIERS[0].name}
            price={PLAN_TIERS[0].price}
            period={PLAN_TIERS[0].aside}
            items={[...PLAN_TIERS[0].items]}
            cta={
              <Button className="w-full" variant="secondary" asChild>
                <Link to="/app">Use the desk</Link>
              </Button>
            }
          />
          <Plan
            name={PLAN_TIERS[1].name}
            price={PLAN_TIERS[1].price}
            period={PLAN_TIERS[1].aside}
            featured
            items={[...PLAN_TIERS[1].items]}
            cta={
              hasHydrated && isPro ? (
                <Button className="w-full" variant="secondary" asChild>
                  <Link to="/app/settings">Manage Pro</Link>
                </Button>
              ) : (
                <div className="space-y-1.5">
                  <Button className="w-full" disabled={busy === "year"} onClick={() => void pay("year")}>
                    {busy === "year" ? "Opening Stripe…" : "Unlock Pro — $79/year"}
                  </Button>
                  <button type="button" className="w-full text-sm text-muted underline" disabled={busy === "month"} onClick={() => void pay("month")}>
                    or $9 a month
                  </button>
                </div>
              )
            }
          />
          <Plan
            name={PLAN_TIERS[2].name}
            price={PLAN_TIERS[2].price}
            period={PLAN_TIERS[2].aside}
            items={[...PLAN_TIERS[2].items]}
            cta={
              <div className="space-y-1.5">
                <Button className="w-full" disabled={busy === "studio_year"} onClick={() => void pay("studio_year")}>
                  {busy === "studio_year" ? "Opening Stripe…" : "Unlock Studio — $279/year"}
                </Button>
                <button type="button" className="w-full text-sm text-muted underline" disabled={busy === "studio_month"} onClick={() => void pay("studio_month")}>
                  or $29 a month
                </button>
              </div>
            }
          />
        </div>
        <p className="mt-4 text-center text-sm text-muted">
          Paying agrees to the{" "}
          <Link to="/terms" className="text-clay underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link to="/privacy" className="text-clay underline">
            Privacy
          </Link>{" "}
          pages. Cards are handled by Stripe, not stored on Letterdue.
        </p>
        <section className="mt-5 rounded-2xl bg-clay px-6 py-6 text-clay-fg sm:px-10">
          <p className="text-xs tracking-[0.2em] uppercase opacity-70">Enterprise</p>
          <h2 className="mt-1 font-display text-2xl">More than five seats. A contract.</h2>
          <p className="mt-2 max-w-2xl text-sm text-clay-fg/80">Email us. We’ll send a private Stripe link. Nothing extra goes on Letterdue.</p>
          <a href="mailto:hello@letterdue.com?subject=Letterdue%20Enterprise" className="mt-4 inline-flex h-11 items-center rounded-md bg-paper px-5 text-sm font-medium text-ink">
            Message hello@letterdue.com
          </a>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function Plan({
  name,
  price,
  period,
  items,
  cta,
  featured,
}: {
  name: string;
  price: string;
  period: string;
  items: string[];
  cta: ReactNode;
  featured?: boolean;
}) {
  return (
    <section className={`flex flex-col rounded-2xl bg-sheet p-5 text-ink shadow-[var(--shadow-sheet)] ${featured ? "ring-2 ring-clay" : "ring-1 ring-line"}`}>
      <p className={`text-xs tracking-[0.16em] uppercase ${featured ? "text-clay" : "text-muted"}`}>{name}</p>
      <p className="mt-2 font-display text-3xl">{price}</p>
      <p className="mt-1 text-xs text-muted">{period}</p>
      <ul className="mt-4 flex-1 space-y-1.5 text-sm">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-clay" />
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-5">{cta}</div>
    </section>
  );
}
