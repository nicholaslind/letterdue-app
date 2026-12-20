import { getSql } from "./db";
import { pullDesk, pushDesk } from "./desk.server";
import { sendInvoiceEmail } from "./email.server";
import { nextFreeInvoiceNumber } from "./invoice-numbers";
import { invoiceTotals, money } from "./money";
import { publicSiteOrigin } from "./site";
import type { Invoice, Settings } from "./types";
import { addDaysISO, todayISO, uid } from "./utils";

async function sqlOffers() {
  const sql = await getSql();
  await sql.query(`
    create table if not exists letter_offers (
      token text primary key,
      owner_email text not null,
      invoice_id text not null,
      kind text not null,
      status text not null default 'open',
      invoice_out_id text,
      created_at timestamptz not null default now()
    )
  `).catch(() => undefined);
  return sql;
}

function token() {
  return `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().slice(0, 8)}`;
}

export function offerUrl(origin: string, offerToken: string) {
  return `${publicSiteOrigin(origin)}/offer/${offerToken}`;
}

export async function ensureOfferUrl(ownerEmail: string, invoice: Invoice, origin: string) {
  const sql = await sqlOffers();
  const owner = ownerEmail.trim().toLowerCase();
  if (invoice.shareToken) {
    const rows = await sql<{ token: string; status: string }>`
      select token, status from letter_offers where token = ${invoice.shareToken} limit 1
    `;
    if (rows[0]?.token) return offerUrl(origin, rows[0].token);
  }
  const existing = await sql<{ token: string }>`
    select token from letter_offers
    where owner_email = ${owner} and invoice_id = ${invoice.id}
    order by created_at desc
    limit 1
  `;
  if (existing[0]?.token) {
    await stampShareToken(owner, invoice.id, existing[0].token);
    return offerUrl(origin, existing[0].token);
  }
  const next = token();
  await sql`
    insert into letter_offers (token, owner_email, invoice_id, kind)
    values (${next}, ${owner}, ${invoice.id}, ${invoice.kind})
  `;
  await stampShareToken(owner, invoice.id, next);
  return offerUrl(origin, next);
}

async function stampShareToken(ownerEmail: string, invoiceId: string, shareToken: string) {
  const desk = await pullDesk(ownerEmail);
  if (!desk?.invoices) return;
  const invoices = desk.invoices.map((inv) => (inv.id === invoiceId ? { ...inv, shareToken } : inv));
  await pushDesk(ownerEmail, { settings: desk.settings, invoices, clients: desk.clients });
}

export async function mintOfferForUser(userId: string, invoiceId: string, origin: string) {
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const email = (users[0]?.email ?? "").trim().toLowerCase();
  if (!email) return { ok: false as const, error: "Sign in first." };
  const desk = await pullDesk(email);
  const invoice = desk?.invoices?.find((inv) => inv.id === invoiceId);
  if (!invoice) return { ok: false as const, error: "That letter isn’t on this desk." };
  if (invoice.kind !== "bid" && invoice.kind !== "estimate") {
    return { ok: false as const, error: "Accept links are for bids and estimates." };
  }
  const url = await ensureOfferUrl(email, invoice, origin);
  return { ok: true as const, url };
}

export type OfferView = {
  ok: true;
  kind: "bid" | "estimate";
  number: string;
  jobName: string;
  clientName: string;
  amount: string;
  validUntil: string;
  from: string;
  status: "open" | "accepted" | "gone";
  invoiceNumber?: string;
};

export async function loadOffer(offerToken: string): Promise<OfferView | { ok: false; error: string }> {
  const sql = await sqlOffers();
  const rows = await sql<{ owner_email: string; invoice_id: string; kind: string; status: string; invoice_out_id: string | null }>`
    select owner_email, invoice_id, kind, status, invoice_out_id from letter_offers where token = ${offerToken} limit 1
  `;
  const row = rows[0];
  if (!row) return { ok: false, error: "This link isn’t a Letterdue offer." };
  const desk = await pullDesk(row.owner_email);
  const invoice = desk?.invoices?.find((inv) => inv.id === row.invoice_id);
  if (!invoice || invoice.status === "void") {
    return { ok: false, error: "That offer isn’t available anymore." };
  }
  const settings = desk?.settings as Settings | undefined;
  const { grand } = invoiceTotals(invoice);
  const out = invoice.convertedToId
    ? desk?.invoices?.find((inv) => inv.id === invoice.convertedToId)
    : row.invoice_out_id
      ? desk?.invoices?.find((inv) => inv.id === row.invoice_out_id)
      : undefined;
  const accepted = invoice.status === "accepted" || row.status === "accepted";
  return {
    ok: true,
    kind: invoice.kind === "estimate" ? "estimate" : "bid",
    number: invoice.number,
    jobName: invoice.jobName || "",
    clientName: invoice.clientName || "",
    amount: money(grand, invoice.currency),
    validUntil: invoice.dueOn,
    from: settings?.businessName?.trim() || settings?.ownerName?.trim() || "the shop",
    status: accepted ? "accepted" : "open",
    invoiceNumber: out?.number,
  };
}

function invoiceFromOffer(src: Invoice, settings: Settings | undefined, used: string[]): Invoice {
  const net = settings?.letterheads?.find((l) => l.id === settings.activeLetterheadId)?.netDays ?? settings?.netDays ?? 14;
  const issued = todayISO();
  const number = nextFreeInvoiceNumber("invoice", used, 1);
  const layout = settings?.isPro
    ? (settings.letterheads?.find((l) => l.id === settings.activeLetterheadId)?.layout ?? src.template)
    : "atelier";
  return {
    id: uid(),
    number,
    kind: "invoice",
    status: "draft",
    template: src.kind === "bid" ? layout : src.template,
    letterheadId: src.letterheadId,
    issuedOn: issued,
    dueOn: addDaysISO(issued, net),
    clientName: src.clientName,
    clientEmail: src.clientEmail,
    clientAddress: src.clientAddress,
    lineItems: src.lineItems.map((line) => ({ ...line, id: uid() })),
    notes: src.notes || (src.jobName ? `Job: ${src.jobName}` : ""),
    salesTaxPct: src.salesTaxPct,
    discount: src.discount,
    currency: src.currency,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    jobName: src.jobName,
    jobSite: src.jobSite,
    scope: src.scope,
    exclusions: src.exclusions,
    convertedFromId: src.id,
  };
}

export async function acceptOffer(offerToken: string) {
  const sql = await sqlOffers();
  const rows = await sql<{ owner_email: string; invoice_id: string; status: string; invoice_out_id: string | null }>`
    select owner_email, invoice_id, status, invoice_out_id from letter_offers where token = ${offerToken} limit 1
  `;
  const row = rows[0];
  if (!row) return { ok: false as const, error: "This link isn’t a Letterdue offer." };
  const desk = await pullDesk(row.owner_email);
  if (!desk) return { ok: false as const, error: "That offer isn’t available anymore." };
  const src = desk.invoices?.find((inv) => inv.id === row.invoice_id);
  if (!src || src.status === "void") return { ok: false as const, error: "That offer isn’t available anymore." };
  const settings = desk.settings as Settings | undefined;
  const already = src.convertedToId ? desk.invoices.find((inv) => inv.id === src.convertedToId) : undefined;
  if (already) {
    return { ok: true as const, already: true as const, invoiceNumber: already.number };
  }
  const made = invoiceFromOffer(
    src,
    settings,
    (desk.invoices ?? []).map((inv) => inv.number),
  );
  const stamp = new Date().toISOString();
  const invoices = [
    made,
    ...(desk.invoices ?? []).map((inv) =>
      inv.id === src.id
        ? { ...inv, status: "accepted" as const, acceptedAt: todayISO(), convertedToId: made.id, updatedAt: stamp }
        : inv,
    ),
  ];
  await pushDesk(row.owner_email, { settings: desk.settings, invoices, clients: desk.clients });
  await sql`
    update letter_offers
    set status = ${"accepted"}, invoice_out_id = ${made.id}
    where token = ${offerToken}
  `;
  const reply = settings?.email?.trim();
  if (reply?.includes("@")) {
    const label = src.kind === "bid" ? "bid" : "estimate";
    await sendInvoiceEmail({
      to: reply,
      subject: `They accepted ${src.number}`,
      text: `${src.clientName || "The client"} accepted ${label} ${src.number}. Invoice ${made.number} is on your desk as a draft. Send it when you’re ready to collect.`,
      fromName: "Letterdue",
    }).catch(() => undefined);
  }
  return { ok: true as const, already: false as const, invoiceNumber: made.number };
}
