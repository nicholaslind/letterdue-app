import { getSql } from "./db";
import { applyStripePayments } from "./invoice-pay";
import type { Invoice } from "./types";

async function withPayments(email: string, desk: { settings: unknown; invoices: Invoice[]; clients: unknown } | null) {
  if (!desk) return null;
  const { paymentsForEmail } = await import("./stripe-events.server");
  const payments = await paymentsForEmail(email);
  return { ...desk, invoices: applyStripePayments(desk.invoices ?? [], payments) };
}

export async function pullDesk(email: string) {
  const sql = await getSql();
  const rows = await sql<{ json: string }>`
    select json from desks where email = ${email} limit 1
  `;
  if (!rows[0]?.json) return null;
  try {
    const parsed = JSON.parse(rows[0].json) as { settings: unknown; invoices: Invoice[]; clients: unknown };
    return await withPayments(email, parsed);
  } catch {
    return null;
  }
}

export async function pushDesk(
  email: string,
  desk: { settings: unknown; invoices: unknown; clients: unknown },
) {
  const sql = await getSql();
  const merged = await withPayments(email, {
    settings: desk.settings,
    invoices: (desk.invoices as Invoice[]) ?? [],
    clients: desk.clients,
  });
  const json = JSON.stringify(merged ?? desk);
  await sql`
    insert into desks (email, json, updated_at)
    values (${email}, ${json}, now())
    on conflict (email) do update set json = excluded.json, updated_at = now()
  `;
}