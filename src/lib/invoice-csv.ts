import { invoiceTotals } from "./money";
import { triggerBlobDownload } from "./save-pdf";
import type { Client, DocKind, Invoice, InvoiceStatus } from "./types";
import { uid } from "./utils";

function csv(rows: string[][]) {
  return rows.map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
}

function save(text: string, name: string) {
  triggerBlobDownload(new Blob([text], { type: "text/csv" }), name);
}

function splitCsvLine(line: string) {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function asKind(value: string): DocKind {
  const v = value.trim().toLowerCase();
  if (v === "estimate") return "estimate";
  if (v === "bid") return "bid";
  return "invoice";
}

function asStatus(value: string): InvoiceStatus {
  const v = value.trim().toLowerCase();
  if (v === "paid") return "paid";
  if (v === "void") return "void";
  if (v === "sent") return "sent";
  if (v === "accepted") return "accepted";
  return "draft";
}

function asDate(value: string) {
  const v = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
}

function asMoney(value: string) {
  const n = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** This login’s desk — not The floor. */
export function downloadDeskCsv(invoices: Invoice[]) {
  save(
    csv([
      ["Number", "Kind", "Client", "Status", "Issued", "Due", "Total", "Paid", "Balance"],
      ...invoices.map((inv) => {
        const t = invoiceTotals(inv);
        return [
          inv.number,
          inv.kind,
          inv.clientName,
          inv.status,
          inv.issuedOn,
          inv.dueOn,
          t.grand.toFixed(2),
          t.paid.toFixed(2),
          t.balance.toFixed(2),
        ];
      }),
    ]),
    "letterdue-desk.csv",
  );
}

export function downloadFloorCsv(rows: { ownerName: string; ownerEmail: string; invoice: Invoice }[]) {
  save(
    csv([
      ["Whose", "Email", "Number", "Kind", "Client", "Status", "Issued", "Due", "Total", "Paid", "Balance"],
      ...rows.map((row) => {
        const t = invoiceTotals(row.invoice);
        return [
          row.ownerName,
          row.ownerEmail,
          row.invoice.number,
          row.invoice.kind,
          row.invoice.clientName,
          row.invoice.status,
          row.invoice.issuedOn,
          row.invoice.dueOn,
          t.grand.toFixed(2),
          t.paid.toFixed(2),
          t.balance.toFixed(2),
        ];
      }),
    ]),
    "letterdue-floor.csv",
  );
}

export function parseInvoiceCsv(text: string) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return [];
  const table = lines.map(splitCsvLine);
  const header = table[0].map((cell) => cell.trim().toLowerCase());
  const col = (names: RegExp) => header.findIndex((h) => names.test(h));
  const numberAt = col(/^number$/);
  const kindAt = col(/^kind$/);
  const clientAt = col(/^(client|name|bill to)$/);
  const statusAt = col(/^status$/);
  const issuedAt = col(/^issued$/);
  const dueAt = col(/^due$/);
  const totalAt = col(/^total$/);
  const paidAt = col(/^paid$/);
  if (numberAt < 0 && clientAt < 0) return [];
  const headed = numberAt >= 0 || clientAt >= 0;
  const rows = headed ? table.slice(1) : table;
  return rows
    .map((row) => {
      const number = (numberAt >= 0 ? row[numberAt] : row[0] || "").trim();
      const clientName = (clientAt >= 0 ? row[clientAt] : row[2] || "").trim();
      if (!number && !clientName) return null;
      const total = asMoney(totalAt >= 0 ? row[totalAt] || "" : "");
      const paid = asMoney(paidAt >= 0 ? row[paidAt] || "" : "");
      const status = asStatus(statusAt >= 0 ? row[statusAt] || "" : paid >= total && total > 0 ? "paid" : "draft");
      return {
        number,
        kind: asKind(kindAt >= 0 ? row[kindAt] || "" : ""),
        clientName,
        status,
        issuedOn: asDate(issuedAt >= 0 ? row[issuedAt] || "" : "") || undefined,
        dueOn: asDate(dueAt >= 0 ? row[dueAt] || "" : "") || undefined,
        total,
        paid,
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));
}

export function importInvoiceCsv(
  text: string,
  ctx: {
    invoices: Invoice[];
    clients: Client[];
    newInvoice: (seed?: Partial<Invoice>) => Invoice;
  },
) {
  const rows = parseInvoiceCsv(text);
  if (!rows.length) return { added: 0, skipped: 0, empty: true as const };
  const have = new Set(ctx.invoices.map((inv) => inv.number.trim().toLowerCase()).filter(Boolean));
  let added = 0;
  let skipped = 0;
  for (const row of rows) {
    const key = (row.number || "").trim().toLowerCase();
    if (key && have.has(key)) {
      skipped += 1;
      continue;
    }
    const person = ctx.clients.find((c) => c.name.trim().toLowerCase() === row.clientName.trim().toLowerCase());
    const seed: Partial<Invoice> = {
      ...(row.number ? { number: row.number } : {}),
      kind: row.kind,
      status: row.status,
      clientName: row.clientName,
      clientEmail: person?.email || "",
      clientAddress: person?.address || "",
      lineItems: [{ id: uid(), description: row.clientName ? `Work for ${row.clientName}` : "Imported", qty: 1, rate: row.total }],
      amountPaid: row.paid || undefined,
      paidOn: row.status === "paid" ? row.issuedOn : undefined,
    };
    if (row.issuedOn) seed.issuedOn = row.issuedOn;
    if (row.dueOn) seed.dueOn = row.dueOn;
    ctx.newInvoice(seed);
    if (key) have.add(key);
    added += 1;
  }
  return { added, skipped, empty: false as const };
}