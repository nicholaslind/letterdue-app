import { getSql } from "./db";
import { pullDesk, pushDesk } from "./desk.server";
import { retainerJobs, retainerSeed } from "./retainers";
import { emailHasPro } from "./stripe.server";
import type { Client, Invoice, Settings } from "./types";
import { formatInvoiceNumber, nextInvoiceSeq, uid } from "./utils";

export async function runRetainers() {
  const sql = await getSql();
  const desks = await sql<{ email: string; json: string }>`select email, json from desks`;
  let spawned = 0;
  for (const row of desks) {
    const owner = row.email.trim().toLowerCase();
    if (!owner || !(await emailHasPro(owner))) continue;
    const live = await pullDesk(owner);
    if (!live) continue;
    const settings = live.settings as Settings;
    const invoices = (live.invoices ?? []) as Invoice[];
    const jobs = retainerJobs(invoices);
    if (!jobs.length) continue;
    let seq = nextInvoiceSeq(
      invoices.map((i) => i.number),
      settings.nextNumber || 1,
    );
    const added: Invoice[] = [];
    for (const job of jobs) {
      const seed = retainerSeed(job.from, job.issued);
      added.push({
        id: uid(),
        number: formatInvoiceNumber("invoice", seq),
        kind: "invoice",
        status: "draft",
        template: job.from.template,
        letterheadId: job.from.letterheadId,
        issuedOn: job.issued,
        dueOn: seed.dueOn || job.issued,
        clientName: job.from.clientName,
        clientEmail: job.from.clientEmail,
        clientAddress: job.from.clientAddress,
        lineItems: seed.lineItems || [],
        notes: job.from.notes,
        salesTaxPct: job.from.salesTaxPct,
        discount: job.from.discount,
        currency: job.from.currency,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        repeat: "month",
        repeatOf: seed.repeatOf,
      });
      seq += 1;
    }
    await pushDesk(owner, {
      settings: { ...settings, nextNumber: Math.max(settings.nextNumber || 1, seq) },
      invoices: [...added, ...invoices],
      clients: live.clients as Client[],
    });
    spawned += added.length;
  }
  return { spawned };
}
