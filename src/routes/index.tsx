import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { InvoicePaper } from "@/components/invoice-paper";
import { PaperStage } from "@/components/paper-stage";
import { Reveal } from "@/components/reveal";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { billToForSlot } from "@/lib/samples";
import type { Invoice, Settings, TemplateId } from "@/lib/types";
import { PLAN_TIERS } from "@/lib/plans";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      { title: "Free Invoice Generator | Letterdue" },
      {
        name: "description",
        content:
          "Create a free invoice online with no account. Print-ready PDF templates, email invoices from the desk, Stripe pay links, and a running tab of who still owes you.",
      },
    ],
  }),
});

function Home() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <section className="relative z-[3]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-8 sm:px-8 sm:py-10 lg:grid-cols-2 lg:py-12">
              <div className="min-w-0">
                <p className="text-xs font-medium tracking-[0.22em] text-clay uppercase">Free invoice generator</p>
                <h1 className="land-hero-copy mt-4 font-display text-4xl leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                  Send the invoice. See who still owes you.
                </h1>
                <p className="mt-5 max-w-lg text-lg text-ink-soft">
                  No account to start. A letter-quality PDF in one sitting. Pro takes the watermark off, emails it, and
                  takes the card.
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Button size="lg" asChild>
                    <Link to="/app">
                      Make a free invoice
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    <Link to="/pricing">Become Pro</Link>
                  </Button>
                </div>
                <p className="mt-4 text-sm text-muted">The free desk never asks you to sign up.</p>
              </div>
              <HeroSheet />
            </div>
          </section>
      <main>
        <section className="land-steps">
          <div className="mx-auto grid max-w-6xl gap-4 px-4 pb-12 pt-4 sm:px-8 md:grid-cols-3">
            <Point n="01" t="Fill the letter" b="Their name. The work. When they owe you. What you see is what prints." />
            <Point n="02" t="Put it in their hands" b="Send it from the desk. Stick a pay link on it. Or print it and walk it over." />
            <Point n="03" t="Watch the tab" b="Who still owes you, one number. Paid is a minus on the letter. Overdue doesn’t hide." />
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-8 lg:grid-cols-2">
              <Reveal from="left">
                <p className="text-xs tracking-[0.2em] text-clay uppercase">Pro · The desk</p>
                <h2 className="mt-2 font-display text-4xl">The tab, then every letter. Resend and Nudge sit on the row.</h2>
                <p className="mt-3 max-w-md text-ink-soft">
                  Who owes you. In vs late for the year. PDF, mark paid, resend, and Shop / Always / Never — on the letter, not buried in a menu.
                </p>
              </Reveal>
              <Reveal from="right" delay={120}>
                <ClipSlot
                  poster="/marketing/desk.jpg?v=2"
                  label="The desk"
                  alt="The desk — the tab, the chart, clients with a balance"
                />
              </Reveal>
            </section>

            <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-8 lg:grid-cols-2">
              <Reveal className="lg:order-2" from="right">
                <p className="text-xs tracking-[0.2em] text-clay uppercase">Pro · Pay links</p>
                <h2 className="mt-2 font-display text-4xl">Ask to be paid from the same page.</h2>
                <p className="mt-3 max-w-md text-ink-soft">
                  Polite, firm, final, or yours. Add a live pay link. Attach the PDF. Send from Letterdue. Replies come back to you — not a black hole.
                </p>
              </Reveal>
              <Reveal from="left" delay={120}>
                <ClipSlot
                  poster="/marketing/ask.jpg?v=2"
                  label="Ask to be paid"
                  alt="Ask to be paid with a pay link and PDF"
                  fit="contain"
                />
              </Reveal>
            </section>

            <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-8 lg:grid-cols-2">
              <Reveal from="left">
                <p className="text-xs tracking-[0.2em] text-clay uppercase">Studio · The floor</p>
                <h2 className="mt-2 font-display text-4xl">Five desks. One board of who still owes the firm.</h2>
                <p className="mt-3 max-w-md text-ink-soft">
                  Every seat’s letters. Whose, how late, mark paid, resend, nudge. CSV of the whole shop. One tab instead of five logins.
                </p>
              </Reveal>
              <Reveal from="right" delay={120}>
                <ClipSlot
                  poster="/marketing/floor.jpg?v=2"
                  label="The floor"
                  alt="The floor — Studio board of every seat’s invoices"
                />
              </Reveal>
            </section>

        <section className="land-why">
          <WhyDesk />
        </section>

        <section className="px-4 py-16 sm:px-8">
            <div className="mx-auto max-w-6xl">
              <Reveal>
                <p className="text-xs tracking-[0.2em] text-clay uppercase">What you actually buy</p>
                <h2 className="mt-3 font-display text-4xl">Desk is free. Pro is one person. Studio is five.</h2>
              </Reveal>
              <div className="mt-10 grid gap-4 md:grid-cols-3">
              {PLAN_TIERS.map((tier, i) => (
                <Reveal key={tier.id} delay={i * 100}>
                  <Compare name={tier.name} price={tier.price} aside={tier.aside} featured={tier.featured} items={[...tier.items]} />
                </Reveal>
              ))}
              </div>
            <Reveal className="mt-8" delay={240}>
            <Button size="lg" asChild>
              <Link to="/pricing">
                See pricing
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            </Reveal>
            </div>
          </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function Point({ n, t, b }: { n: string; t: string; b: string }) {
  return (
    <article className="land-step-card">
      <span className="land-step-index" aria-hidden>
        {n}
      </span>
      <p className="text-[11px] font-medium tracking-[0.22em] text-clay uppercase">Step {n}</p>
      <h3 className="mt-3 max-w-[16ch] font-display text-2xl leading-tight tracking-tight">{t}</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">{b}</p>
    </article>
  );
}

const WHY_POINTS = [
  { k: "The letter", t: "A real US Letter. Open the desk and write — no account." },
  { k: "The tab", t: "One number: who still owes you. Paid is a minus on the letter." },
  { k: "Your Stripe", t: "Pay links land in your account. We never take a slice." },
  { k: "The firm", t: "Five Pro desks, $279. Firm Stripe or each seat — you switch." },
];

function WhyDesk() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-8">
      <Reveal>
        <p className="text-xs tracking-[0.2em] text-clay uppercase">Why this desk</p>
        <h2 className="mt-2 max-w-2xl font-display text-4xl text-navy-fg">They sell a dashboard. We sell a desk.</h2>
        <p className="mt-3 max-w-xl text-navy-fg/75">
          The letter, the running tab, and a pay link that lands in{" "}
          <em className="not-italic text-navy-fg">your</em> Stripe. Pro is $79 a year.
        </p>
      </Reveal>

      <Reveal className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" delay={80}>
        {WHY_POINTS.map((row) => (
          <article key={row.k} className="rounded-2xl bg-sheet p-4 text-ink shadow-[var(--shadow-sheet)]">
            <p className="text-xs tracking-[0.16em] text-clay uppercase">{row.k}</p>
            <p className="mt-2 text-sm leading-relaxed">{row.t}</p>
          </article>
        ))}
      </Reveal>

      <Reveal className="mt-8 flex flex-wrap gap-3" delay={160}>
        <Button size="lg" className="bg-paper text-ink hover:bg-cream" asChild>
          <Link to="/app">
            Make a free invoice
            <ArrowRight className="size-4" />
          </Link>
        </Button>
        <Button size="lg" variant="outline" className="bg-transparent text-navy-fg ring-navy-fg/40 hover:bg-navy-fg hover:text-navy" asChild>
          <Link to="/pricing">Become Pro</Link>
        </Button>
      </Reveal>
    </div>
  );
}

function ClipSlot({
  poster,
  label,
  alt,
  fit = "cover",
}: {
  poster: string;
  label: string;
  alt: string;
  fit?: "cover" | "contain";
}) {
  return (
    <figure className="overflow-hidden rounded-2xl bg-sheet shadow-[var(--shadow-sheet)] ring-1 ring-clay">
      <div className="flex h-8 items-center justify-between gap-3 bg-[#e2dbcf] px-3">
        <div className="flex gap-1.5">
          <span className="size-2 rounded-full bg-clay/50" />
          <span className="size-2 rounded-full bg-clay/30" />
          <span className="size-2 rounded-full bg-clay/18" />
        </div>
        <p className="truncate text-[10px] tracking-[0.16em] text-clay uppercase">{label}</p>
        <span className="size-2" />
      </div>
      <div className="relative aspect-[16/10] bg-[#e2dbcf]">
        <img
          src={poster}
          alt={alt}
          className={
            fit === "contain"
              ? "absolute inset-0 h-full w-full object-contain object-center"
              : "absolute inset-0 h-full w-full object-cover object-top"
          }
        />
      </div>
    </figure>
  );
}

const HERO_PAPERS: { template: TemplateId; kind: Invoice["kind"]; slot: number; name: string }[] = [
  { template: "letterdue", kind: "invoice", slot: 1, name: "Letterdue" },
  { template: "ledger", kind: "invoice", slot: 2, name: "Ledger" },
  { template: "bond", kind: "invoice", slot: 3, name: "Bond" },
  { template: "atelier", kind: "bid", slot: 4, name: "Bid" },
];

function HeroSheet() {
  return (
    <div className="land-sheet relative z-[3] mx-auto w-full min-w-0 max-w-md">
      <div className="relative aspect-[8.5/11] overflow-hidden rounded-[2px] shadow-[var(--shadow-sheet)]">
        {HERO_PAPERS.map((paper, n) => (
          <div
            key={`${paper.template}-${paper.kind}`}
            className="hero-paper hero-paper-cycle absolute inset-0 overflow-hidden"
            aria-hidden={n !== 0}
          >
            <PaperStage>
              <InvoicePaper invoice={demoInvoice(paper.template, paper.slot, paper.kind)} settings={DEMO_SETTINGS} demo printMode />
            </PaperStage>
          </div>
        ))}
      </div>
    </div>
  );
}

const DEMO_SETTINGS: Settings = {
  businessName: "Atelier Rowan",
  ownerName: "Mara Ellison",
  email: "mara@atelierrowan.com",
  phone: "843-555-0144",
  address: "18 King Street\nCharleston, SC 29401",
  currency: "USD",
  netDays: 14,
  nextNumber: 1043,
  setAsidePct: 30,
  isPro: true,
  letterheads: [],
  activeLetterheadId: "",
  services: [],
  signatures: [],
};

function demoInvoice(template: TemplateId, slot = 1, kind: Invoice["kind"] = "invoice"): Invoice {
  const client = billToForSlot(slot);
  return {
    id: `demo-${template}-${kind}`,
    number: kind === "bid" ? "BID-1043" : "INV-1043",
    kind,
    status: "sent",
    template,
    issuedOn: "2026-09-01",
    dueOn: "2026-09-15",
    clientName: client.name,
    clientEmail: client.email,
    clientAddress: client.address,
    lineItems: client.lines.map((line, i) => ({ id: String(i + 1), ...line })),
    notes: client.notes,
    salesTaxPct: 0,
    discount: 0,
    currency: "USD",
    createdAt: "2026-09-01",
    updatedAt: "2026-09-01",
    ...(kind === "bid"
      ? {
          jobName: "East elevation, King Street",
          jobSite: client.address,
          scope: "Measured drawings, two revisions, and a presentation set. Delivered as PDF and two printed boards.",
          exclusions: "Permitting, engineering, and work beyond the property line.",
        }
      : {}),
  };
}

function Compare({
  name,
  price,
  aside,
  items,
  featured,
}: {
  name: string;
  price: string;
  aside?: string;
  items: string[];
  featured?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl bg-sheet p-5 text-ink shadow-[var(--shadow-sheet)] ${featured ? "ring-2 ring-clay" : "ring-1 ring-line"}`}
    >
      <p className={`text-xs tracking-[0.16em] uppercase ${featured ? "text-clay" : "text-muted"}`}>{name}</p>
      <p className="mt-2 font-display text-3xl">{price}</p>
      {aside ? <p className="mt-1 text-xs text-muted">{aside}</p> : null}
      <ul className="mt-4 space-y-1.5 text-sm">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-clay" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
