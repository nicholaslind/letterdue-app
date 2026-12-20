import { Link } from "@tanstack/react-router";
import { useEffect, useState, type RefObject } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mailerStatus, sendClientInvoice } from "@/lib/billing";
import { makeOfferLink } from "@/lib/live-offer";
import { makeLivePayLink } from "@/lib/live-pay";
import { appendAcceptLink, appendPayLink, reminderCopy, stripAcceptLink, stripPayLink, type ReminderTone } from "@/lib/reminders";
import { invoicePdfName, pdfFromInvoice } from "@/lib/invoice-pdf";
import { useLetterdue } from "@/lib/store";
import type { Invoice, Settings } from "@/lib/types";

const tones: { id: ReminderTone; label: string }[] = [
  { id: "polite", label: "Polite" },
  { id: "firm", label: "Firm" },
  { id: "final", label: "Final" },
  { id: "yours", label: "Yours" },
];

function asTone(value?: string): ReminderTone {
  if (value === "firm" || value === "final" || value === "yours" || value === "polite") return value;
  return "polite";
}

export function ReminderPanel({
  invoice,
  settings,
}: {
  invoice: Invoice;
  settings: Settings;
  paperRoot?: RefObject<HTMLDivElement | null>;
}) {
  const upsertInvoice = useLetterdue((s) => s.upsertInvoice);
  const saved = invoice.mailDraft;
  const [tone, setTone] = useState<ReminderTone>(asTone(saved?.tone));
  const seeded = reminderCopy(invoice, settings, tone);
  const [to, setTo] = useState(saved?.to || invoice.clientEmail);
  const [subject, setSubject] = useState(saved?.subject || seeded.subject);
  const [body, setBody] = useState(saved?.body || seeded.body);
  const [toDirty, setToDirty] = useState(false);
  const [subjectDirty, setSubjectDirty] = useState(false);
  const [bodyDirty, setBodyDirty] = useState(Boolean(saved?.body));
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [payLabel, setPayLabel] = useState("");
  const [acceptUrl, setAcceptUrl] = useState<string | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [mailReady, setMailReady] = useState(false);

  useEffect(() => {
    void mailerStatus().then((s) => setMailReady(s.ready)).catch(() => setMailReady(false));
  }, []);

  useEffect(() => {
    setToDirty(false);
    setTo(invoice.clientEmail || "");
  }, [invoice.id]);

  useEffect(() => {
    if (!toDirty) setTo(invoice.clientEmail || "");
  }, [invoice.clientEmail, toDirty]);

  useEffect(() => {
    const next = reminderCopy(invoice, settings, tone);
    if (!subjectDirty) setSubject(next.subject);
    if (!bodyDirty) {
      if (payUrl) setBody(appendPayLink(next.body, payUrl, payLabel));
      else if (acceptUrl && (invoice.kind === "bid" || invoice.kind === "estimate")) {
        setBody(appendAcceptLink(next.body, acceptUrl, invoice.kind));
      } else setBody(next.body);
    }
  }, [
    tone,
    invoice.number,
    invoice.kind,
    invoice.dueOn,
    invoice.clientName,
    invoice.amountPaid,
    invoice.currency,
    invoice.lineItems,
    invoice.discount,
    invoice.salesTaxPct,
    settings.businessName,
    settings.ownerName,
    subjectDirty,
    bodyDirty,
    payUrl,
    payLabel,
    acceptUrl,
  ]);

  const send = async () => {
    if (!settings.isPro) {
      toast.error("Sending from Letterdue is Pro.");
      return;
    }
    if (!isUsableReply(settings.email)) {
      toast.error("Add your email on the letterhead so replies come back to you.");
      return;
    }
    if (!to.trim()) {
      toast.error("Add who to send it to.");
      return;
    }
    setBusy(true);
    try {
      let text = body;
      if ((invoice.kind === "bid" || invoice.kind === "estimate") && !/Accept this (?:bid|estimate):/.test(text)) {
        try {
          const url = await makeOfferLink(invoice.id);
          text = appendAcceptLink(text, url, invoice.kind);
          setAcceptUrl(url);
          setBody(text);
        } catch {
          /* still send */
        }
      }
      const blob = await pdfFromInvoice(invoice, settings);
      const file = new File([blob], invoicePdfName(invoice), { type: "application/pdf" });
      setPdfFile(file);
      const reader = new FileReader();
      const pdfBase64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const v = String(reader.result || "");
          resolve(v.includes(",") ? v.slice(v.indexOf(",") + 1) : v);
        };
        reader.onerror = () => reject(new Error("PDF"));
        reader.readAsDataURL(file);
      });
      const result = await sendClientInvoice({
        data: {
          to: to.trim(),
          subject,
          text,
          replyTo: settings.email.trim(),
          fromName: settings.businessName,
          pdfBase64,
          pdfName: file.name,
        },
      });
      if (!result.sent) {
        toast.error(result.error || "Couldn’t send.");
        return;
      }
      upsertInvoice({
        ...invoice,
        clientEmail: to.trim() || invoice.clientEmail,
        status: invoice.status === "draft" ? "sent" : invoice.status,
        lastSentAt: new Date().toISOString(),
      });
      useLetterdue.getState().rememberSentClient({
        clientName: invoice.clientName,
        clientEmail: to.trim() || invoice.clientEmail,
        clientAddress: invoice.clientAddress,
      });
      toast.success(`Sent to ${to.trim()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t send.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl bg-paper-raised p-5 ring-1 ring-clay/40">
      <h2 className="font-display text-xl">
        {invoice.kind === "bid" ? "Send the bid" : invoice.kind === "estimate" ? "Send the estimate" : "Ask to be paid"}
      </h2>
      <p className="mt-1 text-sm text-muted">
        {settings.isPro
          ? "Sends from Letterdue. Replies go to the email on your letterhead."
          : "Copy or open your mail app. Sending from Letterdue is Pro — so the domain stays clean."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {tones.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTone(t.id)}
            className={`min-h-11 rounded-md px-3 text-sm ring-1 ${tone === t.id ? "bg-navy text-navy-fg ring-navy" : "bg-sheet ring-line"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        <div>
          <Label>To</Label>
          <Input type="email" value={to} onChange={(e) => { setToDirty(true); setTo(e.target.value); }} />
        </div>
        <div>
          <Label>Subject</Label>
          <Input value={subject} onChange={(e) => { setSubjectDirty(true); setSubject(e.target.value); }} />
        </div>
        <div>
          <Label>Email</Label>
          <Textarea className="min-h-36" value={body} onChange={(e) => { setBodyDirty(true); setBody(e.target.value); }} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {settings.isPro && (invoice.kind === "bid" || invoice.kind === "estimate") ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void makeOfferLink(invoice.id)
                .then((url) => {
                  setAcceptUrl(url);
                  setBody((prev) => appendAcceptLink(prev, url, invoice.kind === "estimate" ? "estimate" : "bid"));
                  toast.success("Accept link added");
                })
                .catch((err) => toast.error(err instanceof Error ? err.message : "No link"))
            }
          >
            Add accept link
          </Button>
        ) : null}
        {settings.isPro && invoice.kind === "invoice" ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void makeLivePayLink(invoice.id)
                .then((live) => {
                  setPayUrl(live.url);
                  setPayLabel(live.amountLabel);
                  setBody((prev) => appendPayLink(prev, live.url, live.amountLabel));
                  toast.success("Pay link added");
                })
                .catch((err) => toast.error(err instanceof Error ? err.message : "No link"))
            }
          >
            Add pay link
          </Button>
        ) : null}
        {settings.isPro ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              try {
                const blob = await pdfFromInvoice(invoice, settings);
                setPdfFile(new File([blob], invoicePdfName(invoice), { type: "application/pdf" }));
                toast.success("PDF attached for Send — it won’t download");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Couldn’t attach PDF.");
              }
            }}
          >
            Add PDF
          </Button>
        ) : null}
        {payUrl ? (
          <button type="button" className="text-xs text-muted underline" onClick={() => { setPayUrl(null); setBody((p) => stripPayLink(p)); }}>
            Remove pay link
          </button>
        ) : null}
        {acceptUrl ? (
          <button type="button" className="text-xs text-muted underline" onClick={() => { setAcceptUrl(null); setBody((p) => stripAcceptLink(p)); }}>
            Remove accept link
          </button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {settings.isPro ? (
          <Button size="sm" disabled={busy} onClick={() => void send()}>
            {busy ? "Sending…" : mailReady ? "Send from Letterdue" : "Send from Letterdue (mailer off)"}
          </Button>
        ) : (
          <Button size="sm" asChild>
            <Link to="/pricing">Become Pro to send</Link>
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            void navigator.clipboard.writeText(`${subject}\n\n${body}`).then(() => {
              toast.success("Copied");
            })
          }
        >
          Copy email
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
          }}
        >
          Open mail app
        </Button>
      </div>
    </section>
  );
}

function isUsableReply(value: string) {
  const v = value.trim().toLowerCase();
  if (!v.includes("@")) return false;
  return !v.endsWith(".example") && !v.endsWith(".invalid") && !v.endsWith(".test");
}

