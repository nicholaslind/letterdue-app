import { createFileRoute } from "@tanstack/react-router";
import { LegalA, LegalH, LegalP, LegalPage } from "@/components/legal-page";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: "Privacy | Letterdue" },
      { name: "description", content: "How Letterdue collects, uses, and stores information." },
    ],
  }),
});

function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="September 4, 2026">
      <LegalP>
        Letterdue LLC (“Letterdue,” “we”) runs letterdue.com. This page is how we handle information. It is not a
        substitute for a lawyer if you need one for your own shop.
      </LegalP>

      <section className="space-y-3">
        <LegalH>What we collect</LegalH>
        <LegalP>
          <strong className="font-medium text-ink">Free desk.</strong> Invoices, clients, and letterheads live in this
          browser until you pay. We do not get a copy unless you later create a Pro login and the desk syncs.
        </LegalP>
        <LegalP>
          <strong className="font-medium text-ink">Pro and Studio.</strong> Email, password hash (or Google/X if you
          use those), invoices, clients, letterheads, logos, signatures, and the fact that you paid. Studio owners also
          store teammate emails they invite.
        </LegalP>
        <LegalP>
          <strong className="font-medium text-ink">Payments.</strong> Subscriptions and invoice pay links run through
          Stripe. We store Stripe customer IDs, checkout session IDs, and (if you connect payouts) a Stripe Connect
          account ID. We do not store full card numbers. Stripe’s privacy policy is at{" "}
          <LegalA href="https://stripe.com/privacy">stripe.com/privacy</LegalA>.
        </LegalP>
        <LegalP>
          <strong className="font-medium text-ink">Mail.</strong> If you send an invoice from Letterdue, Resend delivers
          it. We log the To address, subject, and whether it sent so we can rate-limit abuse.
        </LegalP>
        <LegalP>
          <strong className="font-medium text-ink">Site use.</strong> Standard logs (IP, browser) for security and
          uptime. We do not sell this. We do not run ads.
        </LegalP>
      </section>

      <section className="space-y-3">
        <LegalH>How we use it</LegalH>
        <LegalP>
          To run the desk, take Pro/Studio payment, send invoices you ask us to send, mark invoices paid when a client
          pays a pay link, and keep the product from being used as a spam relay. We do not sell lists. We do not train
          public models on your invoices.
        </LegalP>
      </section>

      <section className="space-y-3">
        <LegalH>Who else sees it</LegalH>
        <LegalP>
          Stripe (payments and Connect). Resend (outbound mail). Our host (the servers that store Pro desks). If you
          send an invoice, the recipient sees what you wrote and the PDF. If a client pays a pay link, they pay through
          Stripe to your connected Stripe account — Letterdue is the software in the middle, not the merchant of that
          invoice.
        </LegalP>
      </section>

      <section className="space-y-3">
        <LegalH>Cookies</LegalH>
        <LegalP>
          Sign-in uses a session cookie so we know it’s you. The free desk uses this browser’s storage. Clearing site
          data on a free desk is a full reset.
        </LegalP>
      </section>

      <section className="space-y-3">
        <LegalH>How long we keep it</LegalH>
        <LegalP>
          Pro desks stay while the account exists. If a subscription ends, the login is removed; we may keep the desk
          JSON against that email so it can come back if you pay again. Mail logs are short-lived operational records.
          Stripe keeps payment records on their side as the law requires.
        </LegalP>
      </section>

      <section className="space-y-3">
        <LegalH>Your choices</LegalH>
        <LegalP>
          Change your password in Settings. Cancel Pro in Manage billing (keeps access until the date already paid
          through). Disconnect Stripe payouts in Stripe. Email{" "}
          <LegalA href="mailto:hello@letterdue.com">hello@letterdue.com</LegalA> to ask for a copy or deletion of the
          desk we hold for your login. Free users: clear this site’s data in the browser.
        </LegalP>
      </section>

      <section className="space-y-3">
        <LegalH>Children</LegalH>
        <LegalP>Letterdue is for businesses. It is not directed at children under 13.</LegalP>
      </section>

      <section className="space-y-3">
        <LegalH>Where we are</LegalH>
        <LegalP>
          Letterdue LLC, Louisiana, United States. Servers may be in the US. If you use the site from elsewhere, you
          understand that.
        </LegalP>
      </section>

      <LegalP>
        See also <LegalA href="/terms">Terms</LegalA>.
      </LegalP>
    </LegalPage>
  );
}
