import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getRequestUrl } from "@tanstack/react-start/server";
import Stripe from "stripe";
import { publicSiteOrigin } from "./site";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function loadCompedProEmails() {
  const raw = process.env.COMPED_PRO_EMAILS?.trim() || "";
  if (!raw) return new Set<string>();
  return new Set(
    raw
      .split(",")
      .map((email) => normalizeEmail(email))
      .filter(Boolean),
  );
}

export function isCompedPro(email: string) {
  return loadCompedProEmails().has(normalizeEmail(email));
}

type StripeFile = {
  secretKey: string;
  priceYearly: string;
  priceMonthly: string;
  priceStudioYearly?: string;
  priceStudioMonthly?: string;
  webhookSecret?: string;
};

const BUNDLED_STRIPE: StripeFile = {
  secretKey: "",
  priceYearly: "price_1UEfEvM31GuAIZX48fY80OJx",
  priceMonthly: "price_1UEfFNM31GuAIZX4UmDpgXDh",
  priceStudioYearly: "price_1UEfIxM31GuAIZX46OVyrRHr",
  priceStudioMonthly: "price_1UEfK7M31GuAIZX4BdObGkw6",
  webhookSecret: "",
};

function loadConfig(): StripeFile {
  let file: StripeFile | null = null;
  try {
    const raw = readFileSync(join(process.cwd(), ".grok/stripe.json"), "utf8");
    file = JSON.parse(raw) as StripeFile;
  } catch {
    file = null;
  }
  const base = file ?? BUNDLED_STRIPE;
  return {
    secretKey: process.env.STRIPE_SECRET_KEY?.trim() || base.secretKey,
    priceYearly: process.env.STRIPE_PRICE_YEARLY?.trim() || base.priceYearly,
    priceMonthly: process.env.STRIPE_PRICE_MONTHLY?.trim() || base.priceMonthly,
    priceStudioYearly: process.env.STRIPE_PRICE_STUDIO_YEARLY?.trim() || base.priceStudioYearly,
    priceStudioMonthly: process.env.STRIPE_PRICE_STUDIO_MONTHLY?.trim() || base.priceStudioMonthly,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() || base.webhookSecret,
  };
}

function stripeClient() {
  return new Stripe(loadConfig().secretKey);
}

export function getStripe() {
  return stripeClient();
}

export function stripeWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || loadConfig().webhookSecret?.trim() || "";
}

function returnOrigin(clientOrigin: string) {
  const fromClient = publicSiteOrigin(clientOrigin);
  if (/grok\.me|letterdue\.com|localhost|127\.0\.0\.1|grok-sandbox/i.test(fromClient)) {
    return fromClient;
  }
  try {
    const req = getRequestUrl();
    const host = req.hostname || req.host || "";
    if (/vercel\.app$/i.test(host)) return fromClient;
    const fromReq = publicSiteOrigin(req.origin);
    if (/grok\.me|letterdue\.com/i.test(fromReq)) return fromReq;
  } catch {
    /* ignore */
  }
  return fromClient;
}

export type CheckoutPlan = "year" | "month" | "studio_year" | "studio_month";

export async function createCheckoutUrl(input: { plan: CheckoutPlan; origin: string }) {
  const config = loadConfig();
  const stripe = stripeClient();
  const origin = returnOrigin(input.origin);
  const studio = input.plan.startsWith("studio");
  const price = studio
    ? input.plan === "studio_year"
      ? config.priceStudioYearly
      : config.priceStudioMonthly
    : input.plan === "year"
      ? config.priceYearly
      : config.priceMonthly;
  if (!price) throw new Error("Studio isn’t in Stripe yet. Add the yearly and monthly prices, then paste the IDs.");
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [{ price, quantity: 1 }],
    success_url: `${origin}/login?mode=create&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing?checkout=cancel`,
    billing_address_collection: "auto",
    metadata: { plan: input.plan, kind: studio ? "studio" : "pro" },
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  return { url: session.url };
}

export async function confirmCheckoutSession(sessionId: string) {
  const stripe = stripeClient();
  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["customer"] });
  } catch (err) {
    return { paid: false, email: "", invoiceId: "", error: err instanceof Error ? err.message : "Stripe couldn’t find that payment." };
  }
  for (let i = 0; i < 8 && session.status !== "complete" && session.status !== "expired"; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["customer"] });
  }
  const paid = session.payment_status === "paid";
  if (session.metadata?.kind === "invoice_pay" || session.mode === "payment") {
    if (paid) {
      try {
        const { markInvoicePaidFromCheckout } = await import("./stripe-events.server");
        await markInvoicePaidFromCheckout(session);
      } catch (err) {
        console.error("markInvoicePaidFromCheckout", err);
      }
    }
    return { paid, email: "", invoiceId: session.metadata?.invoiceId || "" };
  }
  const customer = session.customer;
  const customerEmail =
    customer && typeof customer === "object" && "email" in customer ? String(customer.email ?? "") : "";
  const email = normalizeEmail(session.customer_details?.email || session.customer_email || customerEmail || "");
  if (paid && email) {
    const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
    const sub = session.subscription;
    try {
      const { grantPro } = await import("./stripe-events.server");
      await grantPro({
        email,
        customerId,
        plan: String(session.metadata?.plan || "year"),
        sessionId,
        subscriptionId: typeof sub === "string" ? sub : sub?.id,
      });
      const { logReceiptIntent } = await import("./email.server");
      await logReceiptIntent(email);
    } catch (err) {
      console.error("grantPro", err);
    }
  }
  return { paid, email };
}

export async function grantPreviewLogin(email: string) {
  const { dbSource } = await import("./db");
  if (dbSource !== "pglite") return false;
  const normalized = normalizeEmail(email);
  if (!normalized.includes("@")) return false;
  const { ensureBillingSchema } = await import("./stripe-events.server");
  const sql = await ensureBillingSchema();
  await sql`
    insert into pro_entitlements (email, stripe_session_id, plan, status)
    values (${normalized}, ${"preview"}, ${"year"}, ${"active"})
    on conflict (email) do update set status = ${"active"}
  `;
  return true;
}

export async function emailHasPro(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  if (isCompedPro(normalized)) {
    const { ensureCompedStudio } = await import("./studio.server");
    await ensureCompedStudio(normalized).catch(() => undefined);
    return true;
  }
  const { ensureBillingSchema } = await import("./stripe-events.server");
  await ensureBillingSchema();
  await refreshSubscriptionStatus(normalized).catch(() => undefined);
  const { getSql } = await import("./db");
  const sql = await getSql();
  const rows = await sql<{ email: string }>`
    select email from pro_entitlements
    where email = ${normalized} and coalesce(status, ${"active"}) = ${"active"}
  `;
  if (rows.length) return true;
  const seats = await sql<{ email: string }>`
    select m.email from studio_members m
    join studio_accounts a on a.id = m.studio_id
    left join pro_entitlements e on e.email = a.owner_email
    where m.email = ${normalized}
      and coalesce(a.status, ${"active"}) = ${"active"}
      and coalesce(e.status, ${"active"}) = ${"active"}
  `;
  return seats.length > 0;
}

async function refreshSubscriptionStatus(email: string) {
  const { getSql } = await import("./db");
  const sql = await getSql();
  const rows = await sql<{ stripe_customer_id: string | null }>`
    select stripe_customer_id from pro_entitlements where email = ${email} limit 1
  `;
  const customerId = rows[0]?.stripe_customer_id;
  if (!customerId) return;
  const stripe = stripeClient();
  const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 8 });
  const live = subs.data.find((s) => s.status === "active" || s.status === "trialing" || s.status === "past_due");
  if (live) {
    const { grantPro } = await import("./stripe-events.server");
    await grantPro({ email, customerId, subscriptionId: live.id });
    return;
  }
  if (subs.data.some((s) => s.status === "canceled" || s.status === "unpaid" || s.status === "incomplete_expired")) {
    const { revokePro } = await import("./stripe-events.server");
    await revokePro({ email, customerId });
  }
}

export async function userIdHasPro(userId: string) {
  const { getSql } = await import("./db");
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const email = users[0]?.email ? normalizeEmail(users[0].email) : "";
  if (!email) return false;
  return emailHasPro(email);
}

export async function billingAccess(userId: string) {
  const { getSql } = await import("./db");
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const email = users[0]?.email ? normalizeEmail(users[0].email) : "";
  const pro = email ? await emailHasPro(email) : false;
  if (!email || !pro) {
    return {
      pro: false,
      canBill: false,
      payoutReady: false,
      canManagePayouts: false,
      studioRole: null as "owner" | "member" | null,
      hideFloor: false,
    };
  }
  const { loadStudioForEmail } = await import("./studio.server");
  const studio = (await loadStudioForEmail(email)).studio;
  const studioRole = studio?.role ?? null;
  const firm = Boolean(studio && studio.payoutMode !== "each");
  const payoutEmail = firm && studio ? studio.ownerEmail : email;
  const payout = await payoutStatus(payoutEmail);
  const paidThePlan = !isCompedPro(email) && studioRole !== "member";
  return {
    pro: true,
    canBill: paidThePlan,
    payoutReady: payout.ready,
    canManagePayouts: studioRole === "member" ? !firm : true,
    studioRole,
    hideFloor: studio?.payoutMode === "each",
    payoutMode: studio?.payoutMode,
    payoutOwnerEmail: studio?.ownerEmail,
  };
}

export async function createBillingPortalUrl(input: { userId: string; origin: string }) {
  const { getSql } = await import("./db");
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${input.userId} limit 1`;
  const email = users[0]?.email ? normalizeEmail(users[0].email) : "";
  if (!email) return { url: null as string | null, reason: "none" as const, message: "No email on this login." };
  if (isCompedPro(email)) {
    return { url: null, reason: "comped" as const, message: "This login is comped — there’s no Stripe bill to manage." };
  }
  const { loadStudioForEmail } = await import("./studio.server");
  const studio = (await loadStudioForEmail(email)).studio;
  if (studio?.role === "member") {
    return {
      url: null,
      reason: "seat" as const,
      message: `Billing is on ${studio.ownerEmail}. Ask them to manage the subscription.`,
    };
  }
  const stripe = stripeClient();
  let customerId = "";
  const studioRow = await sql<{ stripe_customer_id: string | null }>`
    select stripe_customer_id from studio_accounts where owner_email = ${email} limit 1
  `;
  customerId = studioRow[0]?.stripe_customer_id ?? "";
  if (!customerId) {
    const rows = await sql<{ stripe_customer_id: string | null }>`
      select stripe_customer_id from pro_entitlements where email = ${email} limit 1
    `;
    customerId = rows[0]?.stripe_customer_id ?? "";
  }
  if (!customerId) {
    const list = await stripe.customers.list({ email, limit: 5 });
    customerId = list.data[0]?.id ?? "";
  }
  if (!customerId) {
    return { url: null, reason: "none" as const, message: "Pay once, then Manage billing opens Stripe." };
  }
  try {
    const portal = await openBillingPortal(stripe, customerId, `${returnOrigin(input.origin)}/app/account`);
    return { url: portal.url, reason: null, message: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Couldn’t open Stripe billing.";
    return {
      url: null,
      reason: "stripe" as const,
      message: /portal/i.test(msg)
        ? "Stripe Customer Portal isn’t on yet. Turn it on in Stripe → Settings → Billing → Customer portal."
        : "Stripe couldn’t open billing. Try again in a minute.",
    };
  }
}

async function openBillingPortal(stripe: Stripe, customerId: string, return_url: string) {
  try {
    return await stripe.billingPortal.sessions.create({ customer: customerId, return_url });
  } catch {
    const existing = await stripe.billingPortal.configurations.list({ limit: 1, active: true });
    const configuration =
      existing.data[0]?.id ??
      (
        await stripe.billingPortal.configurations.create({
          business_profile: { headline: "Manage your Letterdue subscription" },
          features: {
            invoice_history: { enabled: true },
            payment_method_update: { enabled: true },
            subscription_cancel: { enabled: true, mode: "at_period_end" },
          },
        })
      ).id;
    return stripe.billingPortal.sessions.create({ customer: customerId, return_url, configuration });
  }
}

export async function createInvoicePayUrl(input: {
  origin: string;
  amount: number;
  currency: string;
  number: string;
  invoiceId: string;
  ownerEmail: string;
}) {
  const stripe = stripeClient();
  const origin = returnOrigin(input.origin);
  const cents = Math.max(50, Math.round(input.amount * 100));
  const { loadStudioForEmail } = await import("./studio.server");
  const studio = (await loadStudioForEmail(input.ownerEmail)).studio;
  const destEmail = studio && studio.payoutMode !== "each" ? studio.ownerEmail : input.ownerEmail;
  const payout = await payoutStatus(destEmail);
  if (!payout.ready || !payout.accountId) {
    throw new Error(
      destEmail !== input.ownerEmail
        ? "The firm hasn’t connected Stripe yet. Ask the owner in Settings."
        : "Connect Stripe in Settings so this pay link deposits to you — not Letterdue.",
    );
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: cents,
          product_data: { name: `Invoice ${input.number}` },
        },
      },
    ],
    payment_intent_data: {
      transfer_data: { destination: payout.accountId },
    },
    success_url: `${origin}/paid`,
    cancel_url: `${origin}/pay-failed`,
    metadata: {
      kind: "invoice_pay",
      invoiceId: input.invoiceId,
      ownerEmail: input.ownerEmail.trim().toLowerCase(),
      number: input.number,
    },
  });
  if (!session.url) throw new Error("Stripe did not return a pay URL.");
  const { rememberPayIntent } = await import("./stripe-events.server");
  await rememberPayIntent({
    sessionId: session.id,
    invoiceId: input.invoiceId,
    ownerEmail: input.ownerEmail.trim().toLowerCase(),
    amountCents: cents,
  });
  return { url: session.url };
}

function isStaleConnectAccount(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /permission denied|does not have permission|no such account|resource_missing|Stripe-Context/i.test(msg);
}

async function connectAccountUsable(stripe: Stripe, accountId: string) {
  if (!accountId) return false;
  try {
    await stripe.v2.core.accounts.retrieve(accountId);
    return true;
  } catch (first) {
    try {
      await stripe.accounts.retrieve(accountId);
      return true;
    } catch (second) {
      if (isStaleConnectAccount(first) || isStaleConnectAccount(second)) return false;
      throw second;
    }
  }
}

async function createLiveConnectAccount(stripe: Stripe, email: string) {
  const account = await stripe.accounts.create({
    type: "express",
    country: "US",
    email,
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    metadata: { letterdue_email: email },
    business_profile: {
      product_description: "Invoices sent with Letterdue. Clients pay this account directly.",
      url: "https://letterdue.com",
    },
  });
  return account.id;
}

export async function payoutStatus(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return { ready: false, accountId: "", message: "No email on this login." };
  const { ensureBillingSchema } = await import("./stripe-events.server");
  const sql = await ensureBillingSchema();
  const rows = await sql<{ stripe_connect_id: string }>`
    select stripe_connect_id from payout_accounts where email = ${normalized} limit 1
  `;
  const accountId = rows[0]?.stripe_connect_id || "";
  if (!accountId) return { ready: false, accountId: "", message: "Not connected." };
  const stripe = stripeClient();
  try {
    if (!(await connectAccountUsable(stripe, accountId))) {
      return { ready: false, accountId: "", message: "Not connected." };
    }
    try {
      const account = await stripe.accounts.retrieve(accountId);
      const ready = Boolean(account.charges_enabled && account.payouts_enabled);
      return {
        ready,
        accountId,
        message: ready ? "Clients pay your Stripe." : "Finish Stripe setup so payouts can land.",
      };
    } catch {
      const account = await stripe.v2.core.accounts.retrieve(accountId);
      const ready = Boolean(account.livemode && !account.closed);
      return {
        ready,
        accountId,
        message: ready ? "Clients pay your Stripe." : "Finish Stripe setup so payouts can land.",
      };
    }
  } catch {
    return { ready: false, accountId: "", message: "Not connected." };
  }
}

export async function createPayoutOnboardingUrl(input: { userId: string; origin: string }) {
  const { getSql } = await import("./db");
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${input.userId} limit 1`;
  const email = users[0]?.email ? normalizeEmail(users[0].email) : "";
  if (!email) return { url: null as string | null, message: "No email on this login." };
  if (!(await emailHasPro(email))) return { url: null, message: "Pro is required to take invoice payments." };
  const { loadStudioForEmail } = await import("./studio.server");
  const studio = (await loadStudioForEmail(email)).studio;
  if (studio?.role === "member" && studio.payoutMode !== "each") {
    return { url: null, message: "Pay links use the firm’s Stripe. Only the owner connects that." };
  }
  const { ensureBillingSchema } = await import("./stripe-events.server");
  const db = await ensureBillingSchema();
  const existing = await db<{ stripe_connect_id: string }>`
    select stripe_connect_id from payout_accounts where email = ${email} limit 1
  `;
  const stripe = stripeClient();
  let accountId = existing[0]?.stripe_connect_id || "";
  try {
    if (accountId && !(await connectAccountUsable(stripe, accountId))) {
      accountId = "";
    }
    if (!accountId) {
      accountId = await createLiveConnectAccount(stripe, email);
      await db`
        insert into payout_accounts (email, stripe_connect_id)
        values (${email}, ${accountId})
        on conflict (email) do update set stripe_connect_id = excluded.stripe_connect_id
      `;
    }
    const origin = returnOrigin(input.origin);
    const makeLink = () =>
      stripe.accountLinks.create({
        account: accountId,
        refresh_url: `${origin}/app/settings?connect=refresh`,
        return_url: `${origin}/app/settings?connect=return`,
        type: "account_onboarding",
      });
    let link;
    try {
      link = await makeLink();
    } catch (err) {
      if (!isStaleConnectAccount(err)) throw err;
      accountId = await createLiveConnectAccount(stripe, email);
      await db`
        insert into payout_accounts (email, stripe_connect_id)
        values (${email}, ${accountId})
        on conflict (email) do update set stripe_connect_id = excluded.stripe_connect_id
      `;
      link = await makeLink();
    }
    const url = "url" in link ? String(link.url ?? "") : "";
    if (!url) return { url: null, message: "Stripe didn’t return an onboarding link." };
    return { url, message: null as string | null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Couldn’t start Stripe payouts.";
    if (isStaleConnectAccount(err)) {
      return { url: null, message: "Connect Stripe again. The old test account can’t be used live." };
    }
    if (/activated in order to create accounts|signed up for Connect|connect_profile|platform_registration|connect_identity/i.test(msg)) {
      return {
        url: null,
        message:
          "Stripe Connect isn’t on for Letterdue yet. In Stripe: left sidebar → Connect → Get started. That’s separate from turning cards on.",
      };
    }
    return { url: null, message: msg };
  }
}

export async function createPayoutDashboardUrl(input: { userId: string }) {
  const { getSql } = await import("./db");
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${input.userId} limit 1`;
  const email = users[0]?.email ? normalizeEmail(users[0].email) : "";
  if (!email) return { url: null as string | null, message: "No email on this login." };
  const { loadStudioForEmail } = await import("./studio.server");
  const studio = (await loadStudioForEmail(email)).studio;
  if (studio?.role === "member" && studio.payoutMode !== "each") {
    return { url: null, message: "Pay links use the firm’s Stripe. Only the owner opens that dashboard." };
  }
  const status = await payoutStatus(email);
  if (!status.accountId) return { url: null, message: "Connect Stripe in Settings first." };
  try {
    const link = await stripeClient().accounts.createLoginLink(status.accountId);
    return { url: link.url, message: null as string | null };
  } catch (err) {
    return { url: null, message: err instanceof Error ? err.message : "Couldn’t open Stripe." };
  }
}
