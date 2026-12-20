import { jsPDF } from "jspdf";
import { invoiceTotals, money, qtyPhrase } from "./money";
import type { Invoice, Settings } from "./types";

/** Last-resort letter when no captured template is stored. Never puts a pay link on the page. */
export function pdfFromInvoiceData(invoice: Invoice, settings: Settings) {
  const doc = new jsPDF({ unit: "in", format: "letter" });
  const { grand, paid, balance } = invoiceTotals(invoice);
  let y = 0.85;
  doc.setFont("times", "bold");
  doc.setFontSize(18);
  doc.text(settings.businessName || "Letterdue", 0.75, y);
  y += 0.28;
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  const from = [settings.ownerName, settings.email, settings.phone, settings.address]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join("\n");
  if (from) {
    doc.text(from, 0.75, y);
    y += 0.18 * from.split("\n").length + 0.1;
  }
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  const title = invoice.kind === "bid" ? "Bid" : invoice.kind === "estimate" ? "Estimate" : "Invoice";
  doc.text(`${title} ${invoice.number}`, 0.75, y);
  y += 0.28;
  doc.setFont("times", "normal");
  doc.setFontSize(11);
  doc.text(`Issued ${invoice.issuedOn} · ${invoice.kind === "bid" ? "Valid until" : "Due"} ${invoice.dueOn}`, 0.75, y);
  y += 0.32;
  if (invoice.kind === "bid" && invoice.jobName) {
    doc.text(`Job ${invoice.jobName}`, 0.75, y);
    y += 0.22;
  }
  doc.setFont("times", "bold");
  doc.text("Bill to", 0.75, y);
  y += 0.22;
  doc.setFont("times", "normal");
  const to = [invoice.clientName, invoice.clientEmail, invoice.clientAddress].filter(Boolean).join("\n");
  doc.text(to || "—", 0.75, y);
  y += 0.2 * Math.max(1, to.split("\n").length) + 0.16;
  doc.setFont("times", "bold");
  doc.text("Lines", 0.75, y);
  y += 0.22;
  doc.setFont("times", "normal");
  for (const line of invoice.lineItems.slice(0, 18)) {
    const left = `${line.description}  ×${qtyPhrase(line.qty, line.unit)}`;
    const right = money(line.qty * line.rate, invoice.currency);
    doc.text(left.slice(0, 70), 0.75, y);
    doc.text(right, 8.0, y, { align: "right" });
    y += 0.2;
    if (y > 9.6) break;
  }
  y += 0.12;
  doc.text(`Total ${money(grand, invoice.currency)}`, 8.0, y, { align: "right" });
  y += 0.2;
  if (paid > 0) {
    doc.text(`Paid ${money(paid, invoice.currency)}`, 8.0, y, { align: "right" });
    y += 0.2;
  }
  doc.setFont("times", "bold");
  doc.text(`Balance ${money(balance, invoice.currency)}`, 8.0, y, { align: "right" });
  y += 0.35;
  doc.setFont("times", "normal");
  if (invoice.notes) {
    doc.setFontSize(9);
    doc.text(invoice.notes.slice(0, 400), 0.75, y, { maxWidth: 7.0 });
  }
  const data = doc.output("datauristring");
  const comma = data.indexOf(",");
  return comma >= 0 ? data.slice(comma + 1) : data;
}
