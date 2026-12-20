import { getSql } from "./db";
import { pullDesk, pushDesk } from "./desk.server";
import { sendInvoiceEmail } from "./email.server";
import { pdfForSend } from "./invoice-print.server";
import { invoiceTotals, money } from "./money";
import {
  appendPayLink,
  clientWantsNudge,
  findClientForInvoice,
  letterTakesNudge,
  reminderCopy,
} from "./reminders";
import { createInvoicePayUrl, emailHasPro } from "./stripe.server";
import type { Client, Invoice, Settings } from "./types";
import { rememberClientOnList } from "./people-from-letter";

function isRealTo(email: string) {
  const v = email.trim().toLowerCase();
  if (!v.includes("@")) return false;
  return !v.endsWith(".example") && !v.endsWith(".invalid") && !v.endsWith(".test");
}

function zoneParts(now: Date, timeZone: string) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const grab = (type: string) => parts.find((p) => p.type === type)?.value || "";
    return {
      hour: Number(grab("hour")),
      date: `${grab("year")}-${grab("month")}-${grab("day")}`,
    };
  } catch {
    const iso = now.toISOString();
    return { hour: now.getUTCHours(), date: iso.slice(0, 10) };
  }
}

function daysSince(iso: string, now: Date) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return 0;
  return (now.getTime() - t) / 86_400_000;
}

type DeskJson = { settings?: Settings; invoices?: Invoice[]; clients?: Client[] };

export async function runNudges(opts?: { origin?: string; onlyEmail?: string; ignoreHour?: boolean; dueNow?: boolean }) {
  const sql = await getSql();
  await sql`
    create table if not exists nudge_log (
      owner_email text not null,
      invoice_id text not null,
      sent_on date not null,
      created_at timestamptz not null default now(),
      primary key (owner_email, invoice_id, sent_on)
    )
  `;
  const origin = (opts?.origin || process.env.APP_ORIGIN || "https://letterdue.com").replace(/\/$/, "");
  const desks = opts?.onlyEmail
    ? await sql<{ email: string; json: string }>`select email, json from desks where email = ${opts.onlyEmail} limit 1`
    : await sql<{ email: string; json: string }>`select email, json from desks`;
  const now = new Date();
  let sent = 0;
  let scanned = 0;
  for (const row of desks) {
    const owner = row.email.trim().toLowerCase();
    if (!owner || !(await emailHasPro(owner))) continue;
    let desk: DeskJson;
    try {
      desk = JSON.parse(row.json) as DeskJson;
    } catch {
      continue;
    }
    const live = (await pullDesk(owner)) ?? desk;
    const settings = (live.settings ?? desk.settings) as Settings | undefined;
    const invoices = (live.invoices ?? desk.invoices ?? []) as Invoice[];
    let clients = (live.clients ?? desk.clients ?? []) as Client[];
    if (!settings) continue;
    const { studioNudgeClock, letterNudgeMap } = await import("./studio.server");
    const clock = await studioNudgeClock(owner);
    const prefs = clock.prefs;
    const nudgeMap = await letterNudgeMap(owner);
    const { hour, date } = zoneParts(now, prefs.timezone);
    if (!opts?.ignoreHour && hour < prefs.hour) continue;
    let dirty = false;
    const added: Invoice[] = [];
    for (const invoice of invoices) {
      scanned += 1;
      if (!letterTakesNudge(invoice)) continue;
      if (invoice.kind === "estimate" || invoice.kind === "bid") continue;
      const { balance } = invoiceTotals(invoice);
      if (balance <= 0) continue;
      const to = invoice.clientEmail.trim();
      if (!isRealTo(to)) continue;
      if (opts?.dueNow) {
        if (invoice.dueOn > date) continue;
      } else {
        const person = findClientForInvoice(invoice, clients);
        if (!clientWantsNudge(nudgeMap.get(`${owner}:${invoice.id}`) ?? invoice.remind ?? person?.remind, prefs.enabled)) continue;
        const anchor = invoice.lastSentAt || `${invoice.issuedOn}T12:00:00`;
        if (daysSince(anchor, now) < prefs.days) continue;
        const already = await sql<{ n: number }>`
          select count(*)::int as n from nudge_log
          where owner_email = ${owner} and invoice_id = ${invoice.id} and sent_on = ${date}::date
        `;
        if ((already[0]?.n ?? 0) > 0) continue;
        const recent = await sql<{ n: number }>`
          select count(*)::int as n from email_log
          where kind in (${"invoice"}, ${"nudge"}) and sent = true and email = ${to.toLowerCase()}
            and created_at > now() - interval '1 day'
        `;
        if ((recent[0]?.n ?? 0) >= 4) continue;
      }
      let payUrl = "";
      try {
        const pay = await createInvoicePayUrl({
          origin,
          amount: balance,
          currency: invoice.currency,
          number: invoice.number,
          invoiceId: invoice.id,
          ownerEmail: owner,
        });
        payUrl = pay.url;
      } catch {
        payUrl = "";
      }
      const overdue = invoice.dueOn < date;
      const copy = reminderCopy(invoice, settings, overdue ? "firm" : "polite");
      const amountLabel = money(balance, invoice.currency);
      const text = payUrl ? appendPayLink(copy.body, payUrl, amountLabel) : copy.body;
      const pdfBase64 = await pdfForSend(owner, invoice, settings);
      const result = await sendInvoiceEmail({
        to,
        subject: copy.subject,
        text,
        replyTo: settings.email,
        fromName: settings.businessName,
        pdfBase64,
        pdfName: `${invoice.number}.pdf`,
      });
      if (!result.sent) continue;
      clients = rememberClientOnList(clients, { ...invoice, clientEmail: to });
      added.push({ ...invoice, clientEmail: to });
      await sql`
        insert into nudge_log (owner_email, invoice_id, sent_on)
        values (${owner}, ${invoice.id}, ${date}::date)
        on conflict do nothing
      `;
      invoice.lastSentAt = now.toISOString();
      invoice.updatedAt = now.toISOString();
      dirty = true;
      sent += 1;
      if (sent >= 40) break;
    }
    if (dirty) {
      await pushDesk(owner, { settings, invoices, clients });
      if (added.length) {
        const { upsertStudioPersonFromLetter } = await import("./studio.server");
        for (const letter of added) await upsertStudioPersonFromLetter(owner, letter);
      }
    }
    if (sent >= 40) break;
  }
  return { sent, scanned };
}

export async function runNudgesForEmail(email: string, origin: string, ignoreHour = true, dueNow = false) {
  return runNudges({ origin, onlyEmail: email.trim().toLowerCase(), ignoreHour, dueNow });
}
