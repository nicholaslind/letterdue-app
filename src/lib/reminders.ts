import { invoiceTotals, money } from "./money";
import type { Client, ClientRemind, Invoice, ReminderCadence, ReminderSettings, Settings } from "./types";

export type ReminderTone = "polite" | "firm" | "final" | "yours";

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: false,
  days: 7,
  hour: 9,
  timezone: "America/Chicago",
};

export const REMINDER_DAYS: ReminderCadence[] = [3, 7, 14, 21];

export function remindersOf(settings: Pick<Settings, "reminders"> | Settings): ReminderSettings {
  const raw = settings.reminders;
  const days = REMINDER_DAYS.includes(raw?.days as ReminderCadence) ? (raw!.days as ReminderCadence) : 7;
  const hour = Number.isFinite(raw?.hour) ? Math.min(23, Math.max(0, Math.round(raw!.hour))) : 9;
  return {
    enabled: Boolean(raw?.enabled),
    days,
    hour,
    timezone: raw?.timezone?.trim() || DEFAULT_REMINDERS.timezone,
  };
}

export function clientWantsNudge(remind: ClientRemind | undefined, shopOn: boolean) {
  if (remind === "on") return true;
  if (remind === "off") return false;
  return shopOn;
}

/** Sent letters only. Drafts stay on the desk — shop nudge never mails them. */
export function letterTakesNudge(invoice: { status?: string }) {
  return invoice.status === "sent";
}

export function findClientForInvoice(invoice: Invoice, clients: Client[]) {
  const mail = invoice.clientEmail.trim().toLowerCase();
  if (mail.includes("@")) {
    const byMail = clients.find((c) => c.email.trim().toLowerCase() === mail);
    if (byMail) return byMail;
  }
  const key = invoice.clientName.trim().toLowerCase();
  if (!key) return undefined;
  return clients.find((c) => c.name.trim().toLowerCase() === key);
}

export function reminderCopy(invoice: Invoice, settings: Settings, tone: ReminderTone) {
  const { balance } = invoiceTotals(invoice);
  const amount = money(balance, invoice.currency);
  const who = invoice.clientName.split(" ")[0] || "there";
  const from = settings.businessName || settings.ownerName || "me";
  const number = invoice.number;
  const due = invoice.dueOn;
  const kind = invoice.kind;

  const kindLabel = kind === "bid" ? "Bid" : kind === "estimate" ? "Estimate" : "Invoice";
  const job = invoice.jobName ? ` for ${invoice.jobName}` : "";

  if (tone === "yours") {
    return { subject: `${kindLabel} ${number}${job}`, body: `Hi ${who},\n\n\n\n${from}` };
  }
  if (kind === "bid") {
    if (tone === "polite") {
      return {
        subject: `Bid ${number}${job} — ${amount}`,
        body: `Hi ${who},\n\nHere’s our bid ${number}${job} for ${amount}. It’s valid until ${due}. Glad to walk the job if you want.\n\nThank you,\n${from}`,
      };
    }
    if (tone === "firm") {
      return {
        subject: `Following up: bid ${number}${job}`,
        body: `Hi ${who},\n\nChecking in on bid ${number}${job} for ${amount}. It stays good through ${due}. Happy to revise scope if the job changed.\n\nThank you,\n${from}`,
      };
    }
    return {
      subject: `Bid ${number}${job} expires ${due}`,
      body: `Hi ${who},\n\nLast note on bid ${number}${job} for ${amount}. It’s valid until ${due}. After that we’ll need to re-price.\n\n${from}`,
    };
  }
  if (kind === "estimate") {
    if (tone === "polite") {
      return {
        subject: `Estimate ${number} — ${amount}`,
        body: `Hi ${who},\n\nHere’s estimate ${number} for ${amount}. It’s good through ${due}. Happy to answer anything on it.\n\nThank you,\n${from}`,
      };
    }
    if (tone === "firm") {
      return {
        subject: `Following up: estimate ${number}`,
        body: `Hi ${who},\n\nChecking in on estimate ${number} for ${amount}. Let me know if you want to go ahead.\n\nThank you,\n${from}`,
      };
    }
    return {
      subject: `Estimate ${number} expires ${due}`,
      body: `Hi ${who},\n\nLast note on estimate ${number} for ${amount}. After ${due} we’ll need to re-price.\n\n${from}`,
    };
  }
  if (tone === "polite") {
    return {
      subject: `Invoice ${number} is due — ${amount}`,
      body: `Hi ${who},\n\nJust a note that invoice ${number} for ${amount} is due ${due}. Happy to answer anything on it.\n\nThank you,\n${from}`,
    };
  }
  if (tone === "firm") {
    return {
      subject: `Invoice ${number} is past due — ${amount}`,
      body: `Hi ${who},\n\nInvoice ${number} for ${amount} was due ${due} and still shows open. Please send payment this week.\n\nThank you,\n${from}`,
    };
  }
  return {
    subject: `Final notice: invoice ${number} — ${amount}`,
    body: `Hi ${who},\n\nThis is a last note on invoice ${number} for ${amount}, due ${due}. If I don’t hear back I’ll pause work until it’s settled.\n\n${from}`,
  };
}

export function appendPayLink(body: string, url: string, amountLabel: string) {
  const stripped = stripPayLink(body);
  return `${stripped.trimEnd()}\n\nPay ${amountLabel}: ${url}`;
}

export function stripPayLink(body: string) {
  return body.replace(/\n\nPay [^\n]+: https?:\/\/\S+$/m, "").trimEnd();
}

export function appendAcceptLink(body: string, url: string, kind: "bid" | "estimate") {
  const stripped = stripAcceptLink(body);
  const label = kind === "bid" ? "Accept this bid" : "Accept this estimate";
  return `${stripped.trimEnd()}\n\n${label}: ${url}`;
}

export function stripAcceptLink(body: string) {
  return body.replace(/\n\nAccept this (?:bid|estimate): https?:\/\/\S+$/m, "").trimEnd();
}
