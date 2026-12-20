import { getSql } from "./db";
import { pdfFromInvoiceData } from "./nudge-pdf.server";
import type { Invoice, Settings } from "./types";

async function ensurePrintTable() {
  const sql = await getSql();
  await sql.query(`
    create table if not exists invoice_prints (
      owner_email text not null,
      invoice_id text not null,
      pdf_base64 text not null,
      updated_at timestamptz not null default now(),
      primary key (owner_email, invoice_id)
    )
  `);
  return sql;
}

export async function saveInvoicePrint(ownerEmail: string, invoiceId: string, pdfBase64: string) {
  const owner = ownerEmail.trim().toLowerCase();
  const id = invoiceId.trim();
  const pdf = pdfBase64.trim();
  if (!owner || !id || !pdf || pdf.length > 6_000_000) return;
  const sql = await ensurePrintTable();
  await sql`
    insert into invoice_prints (owner_email, invoice_id, pdf_base64)
    values (${owner}, ${id}, ${pdf})
    on conflict (owner_email, invoice_id) do update set
      pdf_base64 = excluded.pdf_base64,
      updated_at = now()
  `;
}

export async function loadInvoicePrint(ownerEmail: string, invoiceId: string) {
  const owner = ownerEmail.trim().toLowerCase();
  const id = invoiceId.trim();
  if (!owner || !id) return null;
  const sql = await ensurePrintTable();
  const rows = await sql<{ pdf_base64: string }>`
    select pdf_base64 from invoice_prints where owner_email = ${owner} and invoice_id = ${id} limit 1
  `;
  return rows[0]?.pdf_base64 || null;
}

/** Stored template capture if we have one. Else a plain letter — never a pay link on the page. */
export async function pdfForSend(ownerEmail: string, invoice: Invoice, settings: Settings) {
  const stored = await loadInvoicePrint(ownerEmail, invoice.id);
  if (stored) return stored;
  return pdfFromInvoiceData(invoice, settings);
}
