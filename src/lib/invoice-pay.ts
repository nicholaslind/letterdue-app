import { invoiceTotals } from "./money";
import type { Invoice } from "./types";
import { todayISO } from "./utils";

export function applyStripePayment(invoice: Invoice, sessionId: string, amount: number): Invoice {
  const sessions = invoice.stripePaySessions ?? [];
  if (sessions.includes(sessionId)) return invoice;
  const paid = (invoice.amountPaid || 0) + amount;
  const { grand } = invoiceTotals(invoice);
  const done = paid >= grand - 0.009;
  return {
    ...invoice,
    amountPaid: paid,
    stripePaySessions: [...sessions, sessionId],
    status: done ? "paid" : invoice.status === "draft" ? "sent" : invoice.status,
    paidOn: done ? todayISO() : invoice.paidOn,
    updatedAt: new Date().toISOString(),
  };
}

export function applyStripePayments(invoices: Invoice[], payments: { sessionId: string; invoiceId: string; amount: number }[]) {
  let next = invoices;
  for (const pay of payments) {
    next = next.map((inv) => (inv.id === pay.invoiceId ? applyStripePayment(inv, pay.sessionId, pay.amount) : inv));
  }
  return next;
}
