import { sendClientInvoice } from "./billing";
import { invoicePdfName, pdfFromInvoice } from "./invoice-pdf";
import { makeOfferLink } from "./live-offer";
import { makeLivePayLink } from "./live-pay";
import { invoiceTotals } from "./money";
import { appendAcceptLink, appendPayLink, reminderCopy } from "./reminders";
import { useLetterdue } from "./store";
import type { Invoice, Settings } from "./types";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function isUsableReply(value: string) {
  const v = value.trim().toLowerCase();
  if (!v.includes("@")) return false;
  return !v.endsWith(".example") && !v.endsWith(".invalid") && !v.endsWith(".test");
}

async function blobToBase64(blob: Blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Open invoice for this name that’s due soonest — the one to nudge. */
export function invoiceToResend(invoices: Invoice[], clientName: string): Invoice | null {
  const name = clientName.trim().toLowerCase();
  const open = invoices.filter(
    (i) =>
      i.kind === "invoice" &&
      i.status !== "paid" &&
      i.status !== "void" &&
      i.status !== "accepted" &&
      i.clientName.trim().toLowerCase() === name &&
      invoiceTotals(i).balance > 0,
  );
  if (!open.length) return null;
  const mailed = open.filter((i) => i.clientEmail.includes("@"));
  const pool = mailed.length ? mailed : open;
  return [...pool].sort((a, b) => a.dueOn.localeCompare(b.dueOn) || b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}

/** Current PDF + pay link + tone that matches how late it is. */
export async function sendCurrentInvoiceMail(invoice: Invoice, settings: Settings) {
  if (!settings.isPro) throw new Error("Sending from Letterdue is Pro.");
  if (!isUsableReply(settings.email)) {
    throw new Error("Add your email on the letterhead so replies come back to you.");
  }
  const to = invoice.clientEmail.trim();
  if (!to.includes("@")) throw new Error("Add an email on the letter first.");
  const overdue = invoice.dueOn < todayISO();
  const copy = reminderCopy(invoice, settings, overdue ? "firm" : "polite");
  let body = copy.body;
  if (invoice.kind === "bid" || invoice.kind === "estimate") {
    try {
      const url = await makeOfferLink(invoice.id);
      body = appendAcceptLink(body, url, invoice.kind);
    } catch {
      /* still send the letter */
    }
  } else {
    try {
      const live = await makeLivePayLink(invoice.id);
      body = appendPayLink(body, live.url, live.amountLabel);
    } catch {
      /* Stripe isn’t connected — still send the letter. */
    }
  }
  const blob = await pdfFromInvoice(invoice, settings);
  const file = new File([blob], invoicePdfName(invoice), { type: "application/pdf" });
  const result = await sendClientInvoice({
    data: {
      to,
      subject: copy.subject,
      text: body,
      replyTo: settings.email.trim(),
      fromName: settings.businessName,
      pdfBase64: await blobToBase64(file),
      pdfName: file.name,
    },
  });
  if (!result.sent) throw new Error(result.error || "Couldn’t send.");
  useLetterdue.getState().rememberSentClient({ ...invoice, clientEmail: to });
  return to;
}
