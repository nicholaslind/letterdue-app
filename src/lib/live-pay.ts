import { startInvoicePay } from "./billing";
import { invoiceTotals, money } from "./money";
import { useLetterdue } from "./store";

export async function makeLivePayLink(invoiceId: string) {
  const invoice = useLetterdue.getState().invoices.find((row) => row.id === invoiceId);
  if (!invoice) throw new Error("Invoice not found.");
  const { balance } = invoiceTotals(invoice);
  if (balance <= 0) throw new Error("Nothing due.");
  const { url } = await startInvoicePay({
    data: {
      origin: window.location.origin,
      amount: balance,
      currency: invoice.currency,
      number: invoice.number,
      invoiceId: invoice.id,
    },
  });
  return { url, amountLabel: money(balance, invoice.currency) };
}
