import type { Invoice } from "./types";
import { addDaysISO, addMonthsISO, daysBetweenISO, todayISO, uid } from "./utils";

export function seriesRootId(invoice: Invoice) {
  return invoice.repeatOf || invoice.id;
}

export type RetainerJob = { from: Invoice; issued: string };

export function retainerJobs(invoices: Invoice[], today = todayISO()): RetainerJob[] {
  const groups = new Map<string, Invoice[]>();
  for (const invoice of invoices) {
    if (invoice.kind !== "invoice") continue;
    if (invoice.status === "void") continue;
    if (invoice.repeat !== "month" && !invoice.repeatOf) continue;
    const root = seriesRootId(invoice);
    const list = groups.get(root) ?? [];
    list.push(invoice);
    groups.set(root, list);
  }
  const jobs: RetainerJob[] = [];
  for (const list of groups.values()) {
    const latest = [...list].sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))[0];
    if (!latest || latest.repeat !== "month") continue;
    const issuedOn = new Set(list.map((row) => row.issuedOn));
    let cursor = addMonthsISO(latest.issuedOn, 1);
    let n = 0;
    while (cursor <= today && n < 3) {
      if (!issuedOn.has(cursor)) jobs.push({ from: latest, issued: cursor });
      issuedOn.add(cursor);
      cursor = addMonthsISO(cursor, 1);
      n += 1;
    }
  }
  return jobs;
}

export function retainerSeed(src: Invoice, issued: string): Partial<Invoice> {
  const net = daysBetweenISO(src.issuedOn, src.dueOn);
  return {
    kind: "invoice",
    status: "draft",
    template: src.template,
    letterheadId: src.letterheadId,
    issuedOn: issued,
    dueOn: addDaysISO(issued, net),
    clientName: src.clientName,
    clientEmail: src.clientEmail,
    clientAddress: src.clientAddress,
    lineItems: src.lineItems.map((line) => ({ ...line, id: uid() })),
    notes: src.notes,
    salesTaxPct: src.salesTaxPct,
    discount: src.discount,
    currency: src.currency,
    repeat: "month",
    repeatOf: src.repeatOf || src.id,
  };
}
