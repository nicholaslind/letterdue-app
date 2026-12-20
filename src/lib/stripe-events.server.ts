import type Stripe from "stripe";
import { applyStripePayments } from "./invoice-pay";
import type { Invoice } from "./types";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function sessionEmail(session: Stripe.Checkout.Session) {
  const customer = session.customer;
  const fromCustomer =
    customer && typeof customer === "object" && "email" in customer ? String(customer.email ?? "") : "";
  return normalizeEmail(session.customer_details?.email || session.customer_email || fromCustomer || "");
}

function sessionCustomerId(session: Stripe.Checkout.Session) {
  return typeof session.customer === "string" ? session.customer : session.customer?.id || "";
}

function sessionSubscriptionId(session: Stripe.Checkout.Session) {
  const sub = session.subscription;
  return typeof sub === "string" ? sub : sub?.id || "";
}

export async function ensureBillingSchema() {
  return ensurePayTables();
}

async function ensurePayTables() {
  const { getSql } = await import("./db");
  const sql = await getSql();
  await sql.query(`
    alter table pro_entitlements add column if not exists status text not null default 'active'
  `).catch(() => undefined);
  await sql.query(`
    alter table pro_entitlements add column if not exists stripe_subscription_id text
  `).catch(() => undefined);
  await sql.query(`
    alter table studio_accounts add column if not exists status text not null default 'active'
  `).catch(() => undefined);
  await sql.query(`
    alter table studio_accounts add column if not exists payout_mode text not null default 'firm'
  `).catch(() => undefined);
  await sql.query(`
    alter table studio_accounts add column if not exists clients_json text not null default '[]'
  `).catch(() => undefined);
  await sql.query(`
    alter table studio_accounts add column if not exists share_people boolean not null default true
  `).catch(() => undefined);
  await sql.query(`
    create table if not exists invoice_payments (
      stripe_session_id text primary key,
      invoice_id text not null,
      owner_email text not null,
      amount_cents integer not null,
      created_at timestamptz not null default now()
    )
  `);
  await sql.query(`
    create table if not exists pay_intents (
      stripe_session_id text primary key,
      invoice_id text not null,
      owner_email text not null,
      amount_cents integer not null,
      status text not null default 'open',
      created_at timestamptz not null default now()
    )
  `);
  await sql.query(`
    create table if not exists payout_accounts (
      email text primary key,
      stripe_connect_id text not null,
      created_at timestamptz not null default now()
    )
  `);
  return sql;
}

export async function rememberPayIntent(input: {
  sessionId: string;
  invoiceId: string;
  ownerEmail: string;
  amountCents: number;
}) {
  const sql = await ensurePayTables();
  await sql`
    insert into pay_intents (stripe_session_id, invoice_id, owner_email, amount_cents, status)
    values (${input.sessionId}, ${input.invoiceId}, ${input.ownerEmail}, ${input.amountCents}, ${"open"})
    on conflict (stripe_session_id) do nothing
  `;
}

export async function settleOpenPays(email: string) {
  const sql = await ensurePayTables();
  const owner = normalizeEmail(email);
  const open = await sql<{ stripe_session_id: string }>`
    select stripe_session_id from pay_intents
    where owner_email = ${owner} and status = ${"open"}
  `;
  if (!open.length) return;
  const { getStripe } = await import("./stripe.server");
  const stripe = getStripe();
  for (const row of open) {
    try {
      const session = await stripe.checkout.sessions.retrieve(row.stripe_session_id);
      if (session.payment_status === "paid") {
        await markInvoicePaidFromCheckout(session);
        await sql`update pay_intents set status = ${"paid"} where stripe_session_id = ${row.stripe_session_id}`;
      } else if (session.status === "expired") {
        await sql`update pay_intents set status = ${"expired"} where stripe_session_id = ${row.stripe_session_id}`;
      }
    } catch {
      /* leave open */
    }
  }
}

export async function grantPro(input: {
  email: string;
  customerId?: string;
  plan?: string;
  sessionId?: string;
  subscriptionId?: string;
}) {
  const email = normalizeEmail(input.email);
  if (!email) return;
  const sql = await ensurePayTables();
  const plan = input.plan || "year";
  const kind = plan.startsWith("studio") ? "studio" : "pro";
  await sql`
    insert into pro_entitlements (email, stripe_session_id, plan, stripe_customer_id, stripe_subscription_id, status)
    values (${email}, ${input.sessionId ?? null}, ${plan}, ${input.customerId || null}, ${input.subscriptionId || null}, ${"active"})
    on conflict (email) do update set
      stripe_session_id = coalesce(excluded.stripe_session_id, pro_entitlements.stripe_session_id),
      plan = excluded.plan,
      stripe_customer_id = coalesce(excluded.stripe_customer_id, pro_entitlements.stripe_customer_id),
      stripe_subscription_id = coalesce(excluded.stripe_subscription_id, pro_entitlements.stripe_subscription_id),
      status = ${"active"}
  `;
  if (kind === "studio") {
    await sql`
      insert into studio_accounts (owner_email, stripe_session_id, stripe_customer_id, plan, seats, status)
      values (${email}, ${input.sessionId ?? null}, ${input.customerId || null}, ${plan}, ${5}, ${"active"})
      on conflict (owner_email) do update set
        stripe_session_id = coalesce(excluded.stripe_session_id, studio_accounts.stripe_session_id),
        stripe_customer_id = coalesce(excluded.stripe_customer_id, studio_accounts.stripe_customer_id),
        plan = excluded.plan,
        status = ${"active"}
    `;
    const studios = await sql<{ id: number }>`select id from studio_accounts where owner_email = ${email} limit 1`;
    if (studios[0]) {
      await sql`
        insert into studio_members (studio_id, email, role)
        values (${studios[0].id}, ${email}, ${"owner"})
        on conflict (studio_id, email) do update set role = ${"owner"}
      `;
    }
  }
}

export async function revokePro(input: { email?: string; customerId?: string }) {
  const sql = await ensurePayTables();
  const email = input.email ? normalizeEmail(input.email) : "";
  const customerId = input.customerId || "";
  const rows = await sql<{ email: string }>`
    select email from pro_entitlements
    where (${email} <> ${""} and email = ${email})
       or (${customerId} <> ${""} and stripe_customer_id = ${customerId})
  `;
  const { isCompedPro } = await import("./stripe.server");
  for (const row of rows) {
    if (isCompedPro(row.email)) continue;
    await sql`update pro_entitlements set status = ${"canceled"} where email = ${row.email}`;
    await sql`update studio_accounts set status = ${"canceled"} where owner_email = ${row.email}`;
    await deleteEndedLogins(row.email);
  }
}

async function deleteEndedLogins(ownerEmail: string) {
  const { isCompedPro } = await import("./stripe.server");
  if (isCompedPro(ownerEmail)) return;
  const sql = await ensurePayTables();
  const members = await sql<{ email: string }>`
    select m.email as email from studio_members m
    join studio_accounts a on a.id = m.studio_id
    where a.owner_email = ${ownerEmail}
  `;
  const emails = new Set([ownerEmail, ...members.map((m) => m.email)]);
  for (const address of emails) {
    if (isCompedPro(address)) continue;
    const users = await sql<{ id: string }>`select id from "user" where email = ${address}`;
    for (const u of users) {
      await sql`delete from "session" where "userId" = ${u.id}`;
      await sql`delete from "account" where "userId" = ${u.id}`;
      await sql`delete from "user" where id = ${u.id}`;
    }
  }
}

export async function markInvoicePaidFromCheckout(session: Stripe.Checkout.Session) {
  if (session.mode !== "payment" && session.metadata?.kind !== "invoice_pay") return { applied: false };
  const invoiceId = session.metadata?.invoiceId || "";
  const ownerEmail = normalizeEmail(session.metadata?.ownerEmail || "");
  if (!invoiceId || !ownerEmail) return { applied: false };
  if (session.payment_status !== "paid") return { applied: false };
  const sessionId = session.id;
  const amount = (session.amount_total ?? 0) / 100;
  const amountCents = session.amount_total ?? 0;
  const sql = await ensurePayTables();
  const inserted = await sql<{ stripe_session_id: string }>`
    insert into invoice_payments (stripe_session_id, invoice_id, owner_email, amount_cents)
    values (${sessionId}, ${invoiceId}, ${ownerEmail}, ${amountCents})
    on conflict (stripe_session_id) do nothing
    returning stripe_session_id
  `;
  await sql`update pay_intents set status = ${"paid"} where stripe_session_id = ${sessionId}`;
  const deskRows = await sql<{ json: string }>`select json from desks where email = ${ownerEmail} limit 1`;
  if (deskRows[0]?.json) {
    try {
      const desk = JSON.parse(deskRows[0].json) as { settings: unknown; invoices: Invoice[]; clients: unknown };
      const invoices = applyStripePayments(desk.invoices ?? [], [{ sessionId, invoiceId, amount }]);
      await sql`
        update desks set json = ${JSON.stringify({ ...desk, invoices })}, updated_at = now()
        where email = ${ownerEmail}
      `;
    } catch {
      /* payment row is enough */
    }
  }
  return { applied: true, invoiceId, ownerEmail, amount, duplicate: !inserted.length };
}

export async function paymentsForEmail(email: string) {
  await settleOpenPays(email);
  const sql = await ensurePayTables();
  const rows = await sql<{ stripe_session_id: string; invoice_id: string; amount_cents: number }>`
    select stripe_session_id, invoice_id, amount_cents from invoice_payments where owner_email = ${normalizeEmail(email)}
  `;
  return rows.map((r) => ({
    sessionId: r.stripe_session_id,
    invoiceId: r.invoice_id,
    amount: r.amount_cents / 100,
  }));
}

export async function handleStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.metadata?.kind === "invoice_pay" || session.mode === "payment") {
        await markInvoicePaidFromCheckout(session);
        return;
      }
      const email = sessionEmail(session);
      if (email) {
        await grantPro({
          email,
          customerId: sessionCustomerId(session),
          plan: String(session.metadata?.plan || "year"),
          sessionId: session.id,
          subscriptionId: sessionSubscriptionId(session),
        });
      }
      return;
    }
    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null };
      const sub = invoice.subscription;
      if (!sub) return;
      const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      const email = normalizeEmail(invoice.customer_email || "");
      if (email) {
        await grantPro({
          email,
          customerId,
          subscriptionId: typeof sub === "string" ? sub : sub.id,
        });
      } else if (customerId) {
        const { getSql } = await import("./db");
        const sql = await getSql();
        await sql`update pro_entitlements set status = ${"active"} where stripe_customer_id = ${customerId}`;
        await sql`update studio_accounts set status = ${"active"} where stripe_customer_id = ${customerId}`;
      }
      return;
    }
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
      await revokePro({ customerId });
      return;
    }
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
      const live = sub.status === "active" || sub.status === "trialing" || sub.status === "past_due";
      if (live) {
        const { getSql } = await import("./db");
        const sql = await getSql();
        await sql`
          update pro_entitlements set status = ${"active"}, stripe_subscription_id = ${sub.id}
          where stripe_customer_id = ${customerId || ""}
        `;
        await sql`update studio_accounts set status = ${"active"} where stripe_customer_id = ${customerId || ""}`;
        return;
      }
      if (sub.status === "canceled" || sub.status === "unpaid" || sub.status === "incomplete_expired") {
        await revokePro({ customerId });
      }
      return;
    }
    default:
      return;
  }
}
