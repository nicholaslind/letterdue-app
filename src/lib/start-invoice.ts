import { claimStudioInvoiceNumber } from "@/lib/billing";
import { invoiceNumberTaken, nextFreeInvoiceNumber, usedInvoiceNumbers } from "@/lib/invoice-numbers";
import { useLetterdue } from "@/lib/store";
import type { Invoice } from "@/lib/types";
import { addDaysISO, formatInvoiceNumber } from "@/lib/utils";

function withoutIdentity(seed?: Partial<Invoice>): Partial<Invoice> {
  if (!seed) return {};
  const rest = { ...seed };
  delete rest.id;
  delete rest.number;
  return rest;
}

function withTimeout<T>(promise: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        window.clearTimeout(t);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(t);
        reject(err);
      },
    );
  });
}

function claimNumber(invoiceId: string, kind: Invoice["kind"]) {
  void withTimeout(claimStudioInvoiceNumber(), 2500)
    .then((claim) => {
      if (!claim.claimed) return;
      const state = useLetterdue.getState();
      const current = state.invoices.find((row) => row.id === invoiceId);
      if (!current) return;
      const extra = (claim.numbers ?? []).map((row) => ({ id: row.id, number: row.number }));
      const used = usedInvoiceNumbers(state.invoices, extra, invoiceId);
      let number = formatInvoiceNumber(kind, claim.seq);
      if (invoiceNumberTaken(number, used)) {
        number = nextFreeInvoiceNumber(kind, used, claim.seq);
      }
      if (number === current.number) {
        state.patchSettings({ nextNumber: Math.max(state.settings.nextNumber, claim.seq + 1) });
        return;
      }
      state.upsertInvoice({ ...current, number });
      state.patchSettings({ nextNumber: Math.max(state.settings.nextNumber, claim.seq + 1) });
    })
    .catch(() => undefined);
}

/** Create the letter now. Navigation should be a real <Link>, not a waiting click. */
export function openNewInvoice(seed?: Partial<Invoice>) {
  const rest = withoutIdentity(seed);
  const invoice = useLetterdue.getState().newInvoice(rest);
  claimNumber(invoice.id, invoice.kind);
  return invoice;
}

export async function startNewInvoice(seed?: Partial<Invoice>) {
  return openNewInvoice(seed);
}

export function convertOfferToInvoice(id: string) {
  const next = useLetterdue.getState().convertToInvoice(id);
  if (next) claimNumber(next.id, "invoice");
  return next;
}

export async function startDuplicateInvoice(src: Invoice) {
  return openNewInvoice({
    ...src,
    status: "draft",
    amountPaid: 0,
    paidOn: undefined,
    stripePaySessions: undefined,
    shareToken: undefined,
  });
}

export async function startNextMonthInvoice(src: Invoice, netDays: number) {
  const issued = addDaysISO(src.issuedOn, 30);
  return openNewInvoice({
    ...src,
    issuedOn: issued,
    dueOn: addDaysISO(issued, netDays),
    status: "draft",
    amountPaid: 0,
    paidOn: undefined,
    stripePaySessions: undefined,
    shareToken: undefined,
  });
}