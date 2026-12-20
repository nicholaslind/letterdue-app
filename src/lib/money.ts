import type { Invoice } from "./types";

export function money(n: number, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n || 0);
  } catch {
    return `$${(n || 0).toFixed(2)}`;
  }
}

function num(n: unknown) {
  const v = typeof n === "number" ? n : Number(n);
  return Number.isFinite(v) ? v : 0;
}

export function qtyPhrase(qty: number, unit?: string) {
  if (unit === "hr") return qty === 1 ? "1 hr" : `${qty} hrs`;
  return String(qty);
}

export function lineAmount(qty: unknown, rate: unknown) {
  return num(qty) * num(rate);
}

export function invoiceTotals(invoice: Invoice) {
  const subtotal = invoice.lineItems.reduce((sum, line) => sum + lineAmount(line.qty, line.rate), 0);
  const afterDiscount = Math.max(0, subtotal - num(invoice.discount));
  const tax = afterDiscount * (num(invoice.salesTaxPct) / 100);
  const grand = afterDiscount + tax;
  const paid = num(invoice.amountPaid);
  const balance = Math.max(0, grand - paid);
  return { subtotal, tax, grand, paid, balance };
}

/** What the desk/floor row should show: still due, or what they paid. */
export function rowAmount(invoice: Invoice) {
  if (invoice.status === "void") return 0;
  const t = invoiceTotals(invoice);
  if (invoice.status === "paid") return t.paid > 0 ? t.paid : t.grand;
  return t.balance;
}

export function jarSplit(grand: number, pct: number) {
  const reserved = grand * (pct / 100);
  return { reserved, keep: grand - reserved };
}
