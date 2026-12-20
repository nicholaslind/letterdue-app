import { useNavigate } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { InvoicePaper } from "@/components/invoice-paper";
import { LetterMarkButton, MarkPay, MarkPdf } from "@/components/letter-marks";
import { PaperStage } from "@/components/paper-stage";
import { ReminderPanel } from "@/components/reminder-panel";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listUsedInvoiceNumbers } from "@/lib/billing";
import { invoicePdfName, pdfFromInvoice } from "@/lib/invoice-pdf";
import { invoiceNumberTaken, nextFreeInvoiceNumber, usedInvoiceNumbers } from "@/lib/invoice-numbers";
import { makeLivePayLink } from "@/lib/live-pay";
import { invoiceTotals, jarSplit, lineAmount, money } from "@/lib/money";
import { printInvoice, triggerBlobDownload, usesPdfShare } from "@/lib/save-pdf";
import { convertOfferToInvoice, startDuplicateInvoice, startNextMonthInvoice } from "@/lib/start-invoice";
import { useLetterdue } from "@/lib/store";
import type { Invoice } from "@/lib/types";
import { isProTemplate, letterheadLabel } from "@/lib/types";
import { addDaysISO, retitleNumber, uid } from "@/lib/utils";

export function InvoiceEditor({ invoice }: { invoice: Invoice }) {
  const settings = useLetterdue((s) => s.settings);
  const clients = useLetterdue((s) => s.clients);
  const invoices = useLetterdue((s) => s.invoices);
  const upsertInvoice = useLetterdue((s) => s.upsertInvoice);
  const removeInvoice = useLetterdue((s) => s.removeInvoice);
  const recordPayment = useLetterdue((s) => s.recordPayment);
  const splitDeposit = useLetterdue((s) => s.splitDeposit);
  const selectLetterhead = useLetterdue((s) => s.selectLetterhead);
  const navigate = useNavigate();
  const paperRef = useRef<HTMLDivElement>(null);
  const clientTick = useRef<number | undefined>(undefined);
  const [tab, setTab] = useState<"edit" | "paper">("edit");
  const [payAmt, setPayAmt] = useState("");
  const [firmNumbers, setFirmNumbers] = useState<{ id: string; number: string }[]>([]);
  const [nameDraft, setNameDraft] = useState(invoice.clientName);
  const [emailDraft, setEmailDraft] = useState(invoice.clientEmail);
  const [addressDraft, setAddressDraft] = useState(invoice.clientAddress);
  const totals = invoiceTotals(invoice);
  const kept = jarSplit(totals.grand, settings.setAsidePct);
  const used = usedInvoiceNumbers(invoices, firmNumbers, invoice.id);

  useEffect(() => {
    let live = true;
    void listUsedInvoiceNumbers()
      .then((r) => {
        if (live && r.numbers?.length) setFirmNumbers(r.numbers);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [invoice.id]);

  useEffect(() => {
    setNameDraft(invoice.clientName);
    setEmailDraft(invoice.clientEmail);
    setAddressDraft(invoice.clientAddress);
  }, [invoice.id]);

  const patch = (p: Partial<Invoice>) => upsertInvoice({ ...invoice, ...p });

  const commitClient = (next?: { name?: string; email?: string; address?: string }) => {
    const live = useLetterdue.getState().invoices.find((row) => row.id === invoice.id) ?? invoice;
    const name = next?.name ?? nameDraft;
    const match = clients.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
    let email = next?.email ?? emailDraft;
    let address = next?.address ?? addressDraft;
    if (next?.name !== undefined && match) {
      email = match.email;
      address = match.address;
      setEmailDraft(email);
      setAddressDraft(address);
    }
    upsertInvoice({
      ...live,
      clientName: name,
      clientEmail: email,
      clientAddress: address,
    });
  };

  const queueClient = (next: { name?: string; email?: string; address?: string }) => {
    window.clearTimeout(clientTick.current);
    clientTick.current = window.setTimeout(() => commitClient(next), 800);
  };

  useEffect(() => {
    return () => window.clearTimeout(clientTick.current);
  }, []);

  const takeNumber = (raw: string, kind = invoice.kind, fillEmpty = false) => {
    if (!raw.trim()) {
      if (!fillEmpty) {
        patch({ number: raw });
        return raw;
      }
      const next = nextFreeInvoiceNumber(kind, used, settings.nextNumber);
      patch({ number: next });
      return next;
    }
    if (!invoiceNumberTaken(raw, used)) {
      patch({ number: raw });
      return raw;
    }
    const next = nextFreeInvoiceNumber(kind, used, settings.nextNumber);
    patch({ number: next });
    toast.error(`${raw.trim()} is already used. This letter is ${next}.`);
    return next;
  };

  return (
    <div className="letter-desk min-w-0 overflow-x-hidden pb-24 print:pb-0">
      <div className="letter-switch px-4 pt-3 print:hidden">
        <div className="grid grid-cols-2 overflow-hidden rounded-md ring-1 ring-clay">
          <button
            type="button"
            className={`h-10 text-sm font-semibold ${tab === "edit" ? "bg-clay text-clay-fg" : "bg-sheet text-clay"}`}
            onClick={() => setTab("edit")}
          >
            Edit
          </button>
          <button
            type="button"
            className={`h-10 text-sm font-semibold ${tab === "paper" ? "bg-clay text-clay-fg" : "bg-sheet text-clay"}`}
            onClick={() => setTab("paper")}
          >
            Paper
          </button>
        </div>
      </div>
      <div className="action-row border-b border-line px-4 py-3 sm:px-6 print:hidden">
        <div className="action-row-main">
          <p className="truncate text-xs text-muted">{invoice.number}</p>
          <h1 className="truncate font-display text-2xl">
            {invoice.clientName ||
              (invoice.kind === "bid" ? "New bid" : invoice.kind === "estimate" ? "New estimate" : "New invoice")}
          </h1>
        </div>
        <div className="action-row-btns editor-top-marks">
          <LetterMarkButton
            mark={MarkPdf}
            label="Print / Save PDF"
            className="letter-mark-lg letter-mark-deep"
            onClick={() => {
              if (!usesPdfShare()) {
                printInvoice();
                return;
              }
              void (async () => {
                try {
                  const blob = await pdfFromInvoice(invoice, settings);
                  triggerBlobDownload(blob, invoicePdfName(invoice));
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Couldn’t make the PDF.");
                }
              })();
            }}
          />
          {settings.isPro && invoice.kind === "invoice" ? (
            <LetterMarkButton
              mark={MarkPay}
              label="Copy pay link"
              className="letter-mark-lg letter-mark-deep"
              onClick={() =>
                void makeLivePayLink(invoice.id)
                  .then((live) => {
                    void navigator.clipboard.writeText(live.url);
                    toast.success(`Pay link copied · ${live.amountLabel}`);
                  })
                  .catch((err) => toast.error(err instanceof Error ? err.message : "No link"))
              }
            />
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-b border-line px-4 py-2 sm:px-6 print:hidden">
        {invoice.kind === "estimate" || invoice.kind === "bid" ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              if (invoice.convertedToId) {
                void navigate({ to: "/app/invoice/$id", params: { id: invoice.convertedToId } });
                return;
              }
              const next = convertOfferToInvoice(invoice.id);
              if (!next) {
                toast.error("Couldn’t make the invoice.");
                return;
              }
              toast.success(
                invoice.kind === "bid"
                  ? `${invoice.number} stays a bid. Invoice ${next.number} is open.`
                  : `${invoice.number} stays an estimate. Invoice ${next.number} is open.`,
              );
              void navigate({ to: "/app/invoice/$id", params: { id: next.id } });
            }}
          >
            {invoice.convertedToId || invoice.status === "accepted"
              ? "Open the invoice"
              : invoice.kind === "bid"
                ? "They accepted — make an invoice"
                : "Turn into invoice"}
          </Button>
        ) : null}
        {invoice.kind === "invoice" ? (
          <>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void startNextMonthInvoice(
              invoice,
              settings.letterheads.find((l) => l.id === settings.activeLetterheadId)?.netDays ?? settings.netDays,
            ).then((next) => {
              void navigate({ to: "/app/invoice/$id", params: { id: next.id } });
            });
          }}
        >
          Bill next month
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            const rest = splitDeposit(invoice.id, 50);
            toast.success("50% deposit. Remainder is a new invoice.");
            if (rest) void navigate({ to: "/app/invoice/$id", params: { id: rest.id } });
          }}
        >
          Split deposit
        </Button>
        <div className="flex items-center gap-2">
          <Input className="mt-0 h-9 w-24" placeholder="Amount in" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const n = Number(payAmt);
              if (!n) return;
              recordPayment(invoice.id, n);
              setPayAmt("");
              toast.success("Payment recorded");
            }}
          >
            Record payment
          </Button>
        </div>
          </>
        ) : null}
      </div>
      <div className="letter-panes grid min-w-0 items-start gap-6 px-4 py-6 sm:px-6">
        <div className={`letter-edit min-w-0 print:hidden ${tab === "paper" ? "is-away" : ""}`}>
          <div className="space-y-6">
            <section className="grid gap-3 rounded-xl bg-sheet p-4 ring-1 ring-clay/40 sm:grid-cols-2">
              <div>
                <Label>Kind</Label>
                <Select
                  value={invoice.kind}
                  disabled={invoice.status === "accepted"}
                  onChange={(e) => {
                    const kind = e.target.value as Invoice["kind"];
                    const titled = retitleNumber(invoice.number, kind);
                    const taken = invoiceNumberTaken(titled, used);
                    const number = taken ? nextFreeInvoiceNumber(kind, used, settings.nextNumber) : titled;
                    if (taken) toast.error(`${titled.trim()} is already used. This letter is ${number}.`);
                    patch({
                      kind,
                      number,
                      ...(kind === "bid" && invoice.kind !== "bid" ? { dueOn: addDaysISO(invoice.issuedOn, 30) } : {}),
                    });
                  }}
                >
                  <option value="invoice">Invoice</option>
                  <option value="estimate">Estimate</option>
                  <option value="bid">Bid</option>
                </Select>
              </div>
              {invoice.kind !== "bid" ? (
              <div>
                <Label>Template</Label>
                <Select
                  value={invoice.template}
                  onChange={(e) => {
                    const next = e.target.value as Invoice["template"];
                    if (isProTemplate(next) && !settings.isPro) {
                      toast("Ledger and Bond are Pro");
                      return;
                    }
                    patch({ template: next });
                  }}
                >
                  <option value="atelier">Atelier — letter</option>
                  {settings.isPro ? <option value="letterdue">Letterdue — keep the credit</option> : null}
                  <option value="ledger">{settings.isPro ? "Ledger — compact" : "Ledger — Pro"}</option>
                  <option value="bond">{settings.isPro ? "Bond — long form" : "Bond — Pro"}</option>
                </Select>
              </div>
              ) : null}
              <div>
                <Label>Number</Label>
                <Input
                  value={invoice.number}
                  onChange={(e) => takeNumber(e.target.value)}
                  onBlur={(e) => takeNumber(e.target.value, invoice.kind, true)}
                />
              </div>
              <div>
                <Label>Status</Label>
                <Select value={invoice.status} onChange={(e) => patch({ status: e.target.value as Invoice["status"] })}>
                  <option value="draft">Draft</option>
                  <option value="sent">Sent</option>
                  {invoice.kind === "invoice" || invoice.kind === "estimate" ? <option value="paid">Paid</option> : null}
                  <option value="void">Void</option>
                </Select>
              </div>
              <div>
                <Label>Issued</Label>
                <Input type="date" value={invoice.issuedOn} onChange={(e) => patch({ issuedOn: e.target.value })} />
              </div>
              <div>
                <Label>{invoice.kind === "bid" ? "Valid until" : "Due"}</Label>
                <Input type="date" value={invoice.dueOn} onChange={(e) => patch({ dueOn: e.target.value })} />
              </div>
              {invoice.kind === "invoice" ? (
              <label className="flex items-start gap-2 sm:col-span-2">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  checked={invoice.repeat === "month"}
                  onChange={(e) =>
                    patch({
                      repeat: e.target.checked ? "month" : undefined,
                      repeatOf: e.target.checked ? invoice.repeatOf || invoice.id : invoice.repeatOf,
                    })
                  }
                />
                <span>
                  <span className="block text-sm font-medium">Repeat monthly</span>
                  <span className="text-xs text-muted">Next month a new draft lands on the desk. You send it.</span>
                </span>
              </label>
              ) : null}
              {settings.isPro && settings.letterheads.length ? (
                <div className="sm:col-span-2">
                  <Label>Letterhead</Label>
                  <Select
                    value={
                      settings.letterheads.some((lh) => lh.id === (invoice.letterheadId || settings.activeLetterheadId))
                        ? invoice.letterheadId || settings.activeLetterheadId
                        : settings.activeLetterheadId
                    }
                    onChange={(e) => {
                      selectLetterhead(e.target.value);
                      patch({ letterheadId: e.target.value });
                    }}
                  >
                    {settings.letterheads.map((lh) => (
                      <option key={lh.id} value={lh.id}>
                        {letterheadLabel(lh)}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
            </section>
            <section className="rounded-xl bg-sheet p-4 ring-1 ring-clay/40">
              <Label>Client</Label>
              <Input
                list="letterdue-clients"
                value={nameDraft}
                onChange={(e) => {
                  const name = e.target.value;
                  setNameDraft(name);
                  const match = clients.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
                  if (match) {
                    window.clearTimeout(clientTick.current);
                    setEmailDraft(match.email);
                    setAddressDraft(match.address);
                    commitClient({ name: match.name, email: match.email, address: match.address });
                  } else {
                    queueClient({ name });
                  }
                }}
                onBlur={() => commitClient({ name: nameDraft })}
              />
              <datalist id="letterdue-clients">
                {clients.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Client email</Label>
                  <Input
                    type="email"
                    value={emailDraft}
                    onChange={(e) => {
                      const email = e.target.value;
                      setEmailDraft(email);
                      queueClient({ email });
                    }}
                    onBlur={() => commitClient({ email: emailDraft })}
                  />
                </div>
                <div>
                  <Label>Client address</Label>
                  <Textarea
                    className="min-h-20"
                    value={addressDraft}
                    onChange={(e) => {
                      const address = e.target.value;
                      setAddressDraft(address);
                      queueClient({ address });
                    }}
                    onBlur={() => commitClient({ address: addressDraft })}
                  />
                </div>
              </div>
            </section>
            {invoice.kind === "bid" ? (
              <section className="space-y-3 rounded-xl bg-sheet p-4 ring-1 ring-clay/40">
                <div>
                  <Label>Job</Label>
                  <Input
                    value={invoice.jobName || ""}
                    onChange={(e) => patch({ jobName: e.target.value })}
                    placeholder="What you’re bidding"
                  />
                </div>
                <div>
                  <Label>Job site</Label>
                  <Textarea
                    className="min-h-16"
                    value={invoice.jobSite || ""}
                    onChange={(e) => patch({ jobSite: e.target.value })}
                    placeholder="Where the work is. Can differ from the client address."
                  />
                </div>
                <div>
                  <Label>Scope of work</Label>
                  <Textarea
                    value={invoice.scope || ""}
                    onChange={(e) => patch({ scope: e.target.value })}
                    placeholder="What you will do. The job in sentences, not a line item."
                  />
                </div>
                <div>
                  <Label>Not included</Label>
                  <Textarea
                    className="min-h-16"
                    value={invoice.exclusions || ""}
                    onChange={(e) => patch({ exclusions: e.target.value })}
                    placeholder="Permits, rock, paint, whatever is not in this number."
                  />
                </div>
              </section>
            ) : null}
            <section className="rounded-xl bg-sheet p-4 ring-1 ring-clay/40">
              <div className="mb-2 flex items-center justify-between">
                <Label>{invoice.kind === "bid" ? "Price schedule" : "Lines"}</Label>
                <button type="button" className="text-sm font-semibold text-clay" onClick={() => patch({ lineItems: [...invoice.lineItems, { id: uid(), description: "", qty: 1, rate: 0 }] })}>
                  <Plus className="inline size-4" /> Add
                </button>
              </div>
              {settings.services.length ? (
                <Select
                  className="mb-2"
                  defaultValue=""
                  onChange={(e) => {
                    const svc = settings.services.find((s) => s.id === e.target.value);
                    if (!svc) return;
                    patch({ lineItems: [...invoice.lineItems, { id: uid(), description: svc.description, qty: 1, rate: svc.rate }] });
                    e.target.value = "";
                  }}
                >
                  <option value="">Add a saved service…</option>
                  {settings.services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.description}
                    </option>
                  ))}
                </Select>
              ) : null}
              <div className="space-y-3">
                <div className="hidden grid-cols-[minmax(0,1fr)_4.5rem_3.6rem_6rem_5.5rem_2rem] gap-2 text-[10px] tracking-[0.12em] text-muted uppercase sm:grid">
                  <span>Description</span>
                  <span>Qty</span>
                  <span></span>
                  <span>Rate</span>
                  <span className="text-right">Amount</span>
                  <span></span>
                </div>
                {invoice.lineItems.map((line, i) => (
                  <div
                    key={line.id}
                    className="grid grid-cols-1 gap-2 rounded-lg bg-paper-sunken/80 p-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_3.6rem_6rem_5.5rem_2rem] sm:items-center sm:rounded-none sm:bg-transparent sm:p-0"
                  >
                    <div className="min-w-0">
                      <span className="mb-1 block text-[10px] tracking-[0.12em] text-muted uppercase sm:hidden">Description</span>
                      <Input
                        className="mt-0"
                        placeholder="Description"
                        value={line.description}
                        onChange={(e) => {
                          const next = [...invoice.lineItems];
                          next[i] = { ...line, description: e.target.value };
                          patch({ lineItems: next });
                        }}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:contents">
                      <div className="min-w-0">
                        <span className="mb-1 block text-[10px] tracking-[0.12em] text-muted uppercase sm:hidden">Qty</span>
                        <Input
                          className="mt-0"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step={line.unit === "hr" ? "0.25" : "1"}
                          value={line.qty}
                          onChange={(e) => {
                            const next = [...invoice.lineItems];
                            next[i] = { ...line, qty: Number(e.target.value) || 0 };
                            patch({ lineItems: next });
                          }}
                        />
                      </div>
                      <div className="min-w-0">
                        <span className="mb-1 block text-[10px] tracking-[0.12em] text-muted uppercase sm:hidden">Unit</span>
                        <Select
                          className="mt-0"
                          value={line.unit || "ea"}
                          onChange={(e) => {
                            const next = [...invoice.lineItems];
                            next[i] = { ...line, unit: e.target.value === "hr" ? "hr" : "ea" };
                            patch({ lineItems: next });
                          }}
                        >
                          <option value="ea">ea</option>
                          <option value="hr">hrs</option>
                        </Select>
                      </div>
                      <div className="min-w-0">
                        <span className="mb-1 block text-[10px] tracking-[0.12em] text-muted uppercase sm:hidden">Rate</span>
                        <Input
                          className="mt-0"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.01"
                          value={line.rate}
                          onChange={(e) => {
                            const next = [...invoice.lineItems];
                            next[i] = { ...line, rate: Number(e.target.value) || 0 };
                            patch({ lineItems: next });
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:contents">
                      <p className="text-sm tabular-nums sm:text-right">
                        <span className="mr-2 text-[10px] tracking-[0.12em] text-muted uppercase sm:hidden">Amount</span>
                        {money(lineAmount(line.qty, line.rate), invoice.currency)}
                      </p>
                      <button
                        type="button"
                        className="inline-flex size-10 items-center justify-center rounded-md ring-1 ring-clay/30 sm:size-auto sm:ring-0"
                        onClick={() => patch({ lineItems: invoice.lineItems.filter((l) => l.id !== line.id) })}
                        aria-label="Remove line"
                      >
                        <Trash2 className="size-4 text-clay" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="grid gap-3 rounded-xl bg-sheet p-4 ring-1 ring-clay/40 sm:grid-cols-2">
              <div>
                <Label>Discount</Label>
                <Input type="number" value={invoice.discount} onChange={(e) => patch({ discount: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Sales tax %</Label>
                <Input type="number" value={invoice.salesTaxPct} onChange={(e) => patch({ salesTaxPct: Number(e.target.value) })} />
              </div>
            </section>
            <section className="rounded-xl bg-sheet p-4 ring-1 ring-clay/40">
              <Label>Notes</Label>
              <Textarea value={invoice.notes} onChange={(e) => patch({ notes: e.target.value })} />
            </section>
            <div className="rounded-xl bg-clay px-4 py-4 text-clay-fg">
              <p className="text-xs tracking-[0.16em] uppercase opacity-70">{invoice.kind === "bid" ? "This bid" : "They pay"}</p>
              <p className="font-display text-2xl">{money(totals.grand, invoice.currency)}</p>
              {invoice.kind !== "bid" && totals.paid > 0 ? (
                <p className="mt-1 text-sm">
                  Paid −{money(totals.paid, invoice.currency)} · still due {money(totals.balance, invoice.currency)}
                </p>
              ) : null}
              {invoice.kind === "invoice" ? (
              <p className="mt-2 text-xs opacity-80">
                Jar {settings.setAsidePct}% {money(kept.reserved, invoice.currency)} · take-home {money(kept.keep, invoice.currency)}
              </p>
              ) : null}
            </div>
            <ReminderPanel invoice={invoice} settings={settings} paperRoot={paperRef} />
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void startDuplicateInvoice(invoice).then((copy) => {
                    void navigate({ to: "/app/invoice/$id", params: { id: copy.id } });
                  });
                }}
              >
                Duplicate
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  if (confirm(invoice.kind === "bid" ? "Delete this bid?" : invoice.kind === "estimate" ? "Delete this estimate?" : "Delete this invoice?")) {
                    removeInvoice(invoice.id);
                    void navigate({ to: "/app" });
                  }
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
        <div ref={paperRef} data-print-target className={`letter-paper min-w-0 print:block ${tab === "edit" ? "is-away" : ""}`}>
          <PaperStage>
            <InvoicePaper invoice={invoice} settings={settings} />
          </PaperStage>
        </div>
      </div>
    </div>
  );
}

