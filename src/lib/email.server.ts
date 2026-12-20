import { getSql } from "./db";
import { publicSiteOrigin } from "./site";

function fromAddress() {
  return process.env.RESEND_FROM?.trim() || "Letterdue <invoices@letterdue.com>";
}

function invoiceFrom(name?: string) {
  const branded = (name || "Letterdue").replace(/[<>\n\r]/g, "").trim() || "Letterdue";
  return process.env.RESEND_INVOICE_FROM?.trim() || `${branded} <invoices@letterdue.com>`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "\u0026amp;")
    .replaceAll("<", "\u0026lt;")
    .replaceAll(">", "\u0026gt;")
    .replaceAll('"', "\u0026quot;");
}

function loadResendKey() {
  return process.env.RESEND_API_KEY?.trim() || "";
}

async function resendSend(payload: Record<string, unknown>) {
  const key = loadResendKey();
  if (!key) return { sent: false, error: "no_mailer" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: fromAddress(), ...payload }),
  });
  if (res.ok) return { sent: true, error: "" };
  return { sent: false, error: await res.text() };
}

function isRealEmail(value: string) {
  const v = value.trim().toLowerCase();
  if (!v.includes("@") || v.includes(" ")) return false;
  return !v.endsWith(".example") && !v.endsWith(".invalid") && !v.endsWith(".test");
}

export function mailerConfigured() {
  return Boolean(loadResendKey());
}

export async function sendWelcomeEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const subject = "Letterdue Pro is ready";
  const text = [
    `Pro is on this address: ${normalized}`,
    "",
    "Sign in at https://letterdue.com/login with this email.",
    "The desk you already started is there.",
    "",
    "If you didn’t buy Pro, write us at hello@letterdue.com.",
    "",
    "— Letterdue",
  ].join("\n");
  const html = `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1b1916">
<p>Pro is on this address: <strong>${escapeHtml(normalized)}</strong>.</p>
<p>Sign in at <a href="https://letterdue.com/login">letterdue.com/login</a> with this email. The desk you already started is there.</p>
<p>If you didn’t buy Pro, write us at <a href="mailto:hello@letterdue.com">hello@letterdue.com</a>.</p>
<p>— Letterdue</p>
</div>`;
  const result = await resendSend({ to: [normalized], subject, html, text });
  await log(normalized, "welcome", subject, result);
  return { sent: result.sent };
}

export async function sendInvoiceEmail(opts: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  fromName?: string;
  pdfBase64?: string;
  pdfName?: string;
}) {
  const to = opts.to.trim().toLowerCase();
  const attachments =
    opts.pdfBase64 && opts.pdfName ? [{ filename: opts.pdfName, content: opts.pdfBase64 }] : undefined;
  const html = `<pre style="font-family:system-ui;white-space:pre-wrap">${escapeHtml(opts.text)}</pre>`;
  const result = await resendSend({
    from: invoiceFrom(opts.fromName),
    to: [to],
    subject: opts.subject,
    html,
    text: opts.text,
    ...(opts.replyTo && isRealEmail(opts.replyTo) ? { reply_to: opts.replyTo } : {}),
    ...(attachments ? { attachments } : {}),
  });
  await log(to, "invoice", opts.subject, result);
  return result;
}

export async function sendStudioInviteEmail(opts: { to: string; origin: string; ownerEmail: string }) {
  const to = opts.to.trim().toLowerCase();
  const owner = opts.ownerEmail.trim().toLowerCase();
  const subject = `${owner} added you on Letterdue`;
  const link = `${publicSiteOrigin(opts.origin)}/login?mode=create&email=${encodeURIComponent(to)}`;
  const text = [
    `${owner} added you to their Letterdue Studio.`,
    "",
    `Set a password for ${to}:`,
    link,
    "",
    "That’s a seat on their shop — the same desk as Pro, plus The floor if they share it.",
    "If you weren’t expecting this, ignore the letter or write hello@letterdue.com.",
    "",
    "— Letterdue",
  ].join("\n");
  const html = `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1b1916">
<p><strong>${escapeHtml(owner)}</strong> added you to their Letterdue Studio.</p>
<p>Set a password for ${escapeHtml(to)}:<br /><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
<p>That’s a seat on their shop — the same desk as Pro, plus The floor if they share it.</p>
<p>If you weren’t expecting this, ignore the letter or write <a href="mailto:hello@letterdue.com">hello@letterdue.com</a>.</p>
<p>— Letterdue</p>
</div>`;
  const result = await resendSend({ to: [to], subject, html, text });
  await log(to, "studio_invite", subject, result);
  return result;
}

export async function logReceiptIntent(email: string) {
  await log(email.trim().toLowerCase(), "receipt", "Stripe receipt", { sent: true, error: "" });
}

async function log(email: string, kind: string, subject: string, result: { sent: boolean; error: string }) {
  const sql = await getSql();
  await sql`
    insert into email_log (email, kind, subject, sent, error)
    values (${email}, ${kind}, ${subject}, ${result.sent}, ${result.error || null})
  `;
}
