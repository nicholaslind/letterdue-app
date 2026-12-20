import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { invoiceTotals, lineAmount, money, qtyPhrase } from "@/lib/money";
import type { Invoice as Inv, LogoPlace, Settings as Set } from "@/lib/types";
import { DEFAULT_LOGO_PLACE, applyLetterhead, clampLogoPlace, paperLayout, showsLetterdueMark } from "@/lib/types";
import { Mark } from "@/components/brand";

function paperSettings(invoice: Inv, settings: Set): Set {
  const id = invoice.letterheadId || settings.activeLetterheadId;
  const lh = settings.letterheads?.find((row) => row.id === id);
  if (!lh) return settings;
  if (settings.activeLetterheadId === lh.id) {
    return {
      ...settings,
      logoDataUrl: settings.logoDataUrl || lh.logoDataUrl,
      logoPlace: settings.logoPlace || lh.logoPlace,
    };
  }
  return applyLetterhead(settings, lh);
}

export function InvoicePaper({
  invoice,
  settings,
  printMode,
  demo,
  placeLogo,
  onLogoPlace,
  onLogoPlaceEnd,
  onLogoSelect,
}: {
  invoice: Inv;
  settings: Set;
  printMode?: boolean;
  demo?: boolean;
  placeLogo?: boolean;
  onLogoPlace?: (place: LogoPlace) => void;
  onLogoPlaceEnd?: (place: LogoPlace) => void;
  onLogoSelect?: () => void;
}) {
  const paper = paperSettings(invoice, settings);
  const isPro = paper.isPro;
  const showWatermark = showsLetterdueMark(invoice.template, isPro, demo);
  const template = !isPro ? "atelier" : paperLayout(invoice.template);
  const totals = invoiceTotals(invoice);
  const sig = paper.signatures?.find((s) => s.id === paper.activeSignatureId);

  return (
    <article
      {...(!demo ? { "data-invoice-sheet": "" } : {})}
      className={`relative mx-auto flex min-h-[11in] w-[8.5in] flex-col overflow-hidden bg-sheet text-ink ${printMode ? "" : "shadow-[var(--shadow-sheet)]"}`}
      style={{ color: "#1b1916", background: "#fffcf7", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
    >
      {showWatermark ? <WatermarkHeader /> : null}
      {invoice.kind === "bid" ? (
        <BidLetter invoice={invoice} settings={paper} totals={totals} sig={sig?.dataUrl} />
      ) : template === "ledger" ? (
        <Ledger invoice={invoice} settings={paper} totals={totals} sig={sig?.dataUrl} />
      ) : template === "bond" ? (
        <Bond invoice={invoice} settings={paper} totals={totals} sig={sig?.dataUrl} />
      ) : (
        <Atelier invoice={invoice} settings={paper} totals={totals} sig={sig?.dataUrl} />
      )}
      {showWatermark ? <WatermarkFooter /> : null}
      {isPro && paper.logoDataUrl ? (
        <PaperLogo
          src={paper.logoDataUrl}
          place={paper.logoPlace}
          editable={placeLogo}
          onPlace={onLogoPlace}
          onPlaceEnd={onLogoPlaceEnd}
          onSelect={onLogoSelect}
        />
      ) : null}
    </article>
  );
}

function PaperLogo({
  src,
  place,
  editable,
  onPlace,
  onPlaceEnd,
  onSelect,
}: {
  src: string;
  place?: LogoPlace;
  editable?: boolean;
  onPlace?: (place: LogoPlace) => void;
  onPlaceEnd?: (place: LogoPlace) => void;
  onSelect?: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const box = clampLogoPlace(place ?? DEFAULT_LOGO_PLACE);

  const startDrag = (e: ReactPointerEvent, mode: "move" | "resize") => {
    if (!editable) return;
    e.preventDefault();
    e.stopPropagation();
    const node = rootRef.current;
    const sheet = node?.closest("[data-invoice-sheet]") as HTMLElement | null;
    if (!node || !sheet) return;
    node.setPointerCapture(e.pointerId);
    const sheetBox = sheet.getBoundingClientRect();
    const origin = { x: e.clientX, y: e.clientY, place: box };
    let next = box;
    const move = (ev: PointerEvent) => {
      const dx = ((ev.clientX - origin.x) / Math.max(sheetBox.width, 1)) * 100;
      const dy = ((ev.clientY - origin.y) / Math.max(sheetBox.height, 1)) * 100;
      next =
        mode === "move"
          ? clampLogoPlace({ ...origin.place, x: origin.place.x + dx, y: origin.place.y + dy })
          : clampLogoPlace({ ...origin.place, w: origin.place.w + dx });
      onPlace?.(next);
    };
    const up = () => {
      node.releasePointerCapture(e.pointerId);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      onPlaceEnd?.(next);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    <div
      ref={rootRef}
      data-paper-logo=""
      className={
        editable
          ? "absolute z-[6] cursor-grab touch-none active:cursor-grabbing"
          : onSelect
            ? "absolute z-[6] cursor-pointer touch-none"
            : "pointer-events-none absolute z-[6]"
      }
      style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%` }}
      onPointerDown={
        editable ? (e) => startDrag(e, "move") : onSelect ? (e) => { e.stopPropagation(); onSelect(); } : undefined
      }
    >
      <img src={src} alt="" draggable={false} className="block h-auto w-full select-none object-contain" />
      {editable ? (
        <span
          role="presentation"
          aria-hidden
          className="absolute right-0 bottom-0 size-3.5 translate-x-1/3 translate-y-1/3 rounded-[2px] bg-clay ring-2 ring-[#fffcf7]"
          onPointerDown={(e) => startDrag(e, "resize")}
        />
      ) : null}
    </div>
  );
}

function FromLines({ settings, compact }: { settings: Set; compact?: boolean }) {
  return (
    <>
      <p className={compact ? "font-display text-2xl" : "font-display text-3xl"}>{settings.businessName || "Your studio"}</p>
      {settings.ownerName ? <p className={compact ? "mt-1 text-xs opacity-90" : "mt-1 text-sm"}>{settings.ownerName}</p> : null}
      {settings.phone ? <p className={`text-xs ${compact ? "opacity-80" : "text-muted"}`}>{settings.phone}</p> : null}
      <p className={`whitespace-pre-line text-xs ${compact ? "mt-1 opacity-80" : "mt-2 text-muted"}`}>{settings.address}</p>
      {settings.email ? <p className={`text-xs ${compact ? "opacity-80" : "text-muted"}`}>{settings.email}</p> : null}
    </>
  );
}

function Atelier({
  invoice,
  settings,
  totals,
  sig,
}: {
  invoice: Inv;
  settings: Set;
  totals: ReturnType<typeof invoiceTotals>;
  sig?: string;
}) {
  return (
    <div className="px-10 py-10">
      <header className="flex items-start justify-between gap-6">
        <div>
          <FromLines settings={settings} />
        </div>
        <div className="text-right">
          <p className="text-xs tracking-[0.2em] text-navy uppercase">{invoice.kind}</p>
          <p className="mt-1 font-mono text-sm">{invoice.number}</p>
          <p className="mt-3 text-xs text-muted">Issued {invoice.issuedOn}</p>
          <p className="text-xs text-muted">Due {invoice.dueOn}</p>
        </div>
      </header>
      <div className="mt-10 border-t border-line pt-6">
        <p className="text-xs tracking-[0.16em] text-navy uppercase">Bill to</p>
        <p className="mt-1 font-medium">{invoice.clientName || "Client"}</p>
        <p className="whitespace-pre-line text-xs text-muted">{invoice.clientAddress}</p>
        <p className="text-xs text-muted">{invoice.clientEmail}</p>
      </div>
      <table className="mt-8 w-full text-sm">
        <thead>
          <tr className="border-b border-ink/70 text-left text-xs tracking-[0.14em] text-navy uppercase">
            <th className="py-2 font-medium">Description</th>
            <th className="py-2 text-right font-medium">Qty</th>
            <th className="py-2 text-right font-medium">Rate</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lineItems.map((line) => (
            <tr key={line.id} className="border-b border-line">
              <td className="py-3">{line.description}</td>
              <td className="py-3 text-right tabular-nums">{qtyPhrase(line.qty, line.unit)}</td>
              <td className="py-3 text-right tabular-nums">{money(line.rate, invoice.currency)}</td>
              <td className="py-3 text-right tabular-nums">{money(lineAmount(line.qty, line.rate), invoice.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-6 flex justify-end">
        <DueBlock invoice={invoice} totals={totals} />
      </div>
      {invoice.notes ? <p className="mt-8 text-sm text-ink-soft">{invoice.notes}</p> : null}
      <Sign sig={sig} />
    </div>
  );
}

function Ledger({
  invoice,
  settings,
  totals,
  sig,
}: {
  invoice: Inv;
  settings: Set;
  totals: ReturnType<typeof invoiceTotals>;
  sig?: string;
}) {
  return (
    <div>
      <header className="flex items-start justify-between bg-navy px-8 py-6 text-navy-fg">
        <div>
          <FromLines settings={settings} compact />
        </div>
        <div className="text-right">
          <p className="text-xs tracking-[0.2em] uppercase opacity-80">{invoice.kind}</p>
          <p className="font-mono text-sm">{invoice.number}</p>
        </div>
      </header>
      <div className="px-8 py-6">
        <div className="grid grid-cols-2 gap-6 text-sm">
          <div>
            <p className="text-xs tracking-[0.16em] text-navy uppercase">Bill to</p>
            <p className="mt-1 font-medium">{invoice.clientName || "Client"}</p>
            <p className="whitespace-pre-line text-xs text-muted">{invoice.clientAddress}</p>
            <p className="text-xs text-muted">{invoice.clientEmail}</p>
          </div>
          <div className="text-right text-xs text-muted">
            <p>Issued {invoice.issuedOn}</p>
            <p>Due {invoice.dueOn}</p>
          </div>
        </div>
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b border-navy/30 text-left text-xs text-navy uppercase">
              <th className="py-2">Item</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lineItems.map((line) => (
              <tr key={line.id} className="border-b border-line">
                <td className="py-2">
                  {line.description} <span className="text-muted">×{qtyPhrase(line.qty, line.unit)}</span>
                </td>
                <td className="py-2 text-right tabular-nums">{money(lineAmount(line.qty, line.rate), invoice.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 px-4 py-3" style={{ background: "#f4efe6" }}>
          <DueBlock invoice={invoice} totals={totals} />
        </div>
        {invoice.notes ? <p className="mt-4 text-sm text-ink-soft">{invoice.notes}</p> : null}
        <Sign sig={sig} />
      </div>
    </div>
  );
}

function Bond({
  invoice,
  settings,
  totals,
  sig,
}: {
  invoice: Inv;
  settings: Set;
  totals: ReturnType<typeof invoiceTotals>;
  sig?: string;
}) {
  return (
    <div className="flex flex-1 flex-col px-12 py-12">
      <p className="text-[11px] tracking-[0.32em] text-navy uppercase">Bond · statement of account</p>
      <div className="mt-4 flex items-end justify-between gap-10 border-b-2 border-ink pb-6">
        <div className="min-w-0">
          <FromLines settings={settings} />
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] tracking-[0.22em] text-muted uppercase">{invoice.kind}</p>
          <p className="mt-2 font-mono text-base tracking-wide">{invoice.number}</p>
        </div>
      </div>

      <dl className="mt-8 grid grid-cols-4 gap-x-8 gap-y-3 border-b border-line pb-8">
        <div>
          <dt className="text-[11px] tracking-[0.18em] text-muted uppercase">Issued</dt>
          <dd className="mt-2 font-mono text-sm tracking-wide">{invoice.issuedOn}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-[0.18em] text-muted uppercase">Due</dt>
          <dd className="mt-2 font-mono text-sm tracking-wide">{invoice.dueOn}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-[0.18em] text-muted uppercase">Currency</dt>
          <dd className="mt-2 font-mono text-sm tracking-wide">{invoice.currency}</dd>
        </div>
        <div>
          <dt className="text-[11px] tracking-[0.18em] text-muted uppercase">Amount due</dt>
          <dd className="mt-2 font-mono text-sm tracking-wide">{money(totals.balance, invoice.currency)}</dd>
        </div>
      </dl>

      <div className="mt-8 grid grid-cols-2 gap-12 text-sm leading-7">
        <div>
          <p className="text-[11px] tracking-[0.18em] text-navy uppercase">From</p>
          {settings.ownerName ? <p className="mt-2 font-medium">{settings.ownerName}</p> : null}
          <p className="whitespace-pre-line text-ink-soft">{settings.address}</p>
          {settings.phone ? <p className="text-ink-soft">{settings.phone}</p> : null}
          <p className="text-ink-soft">{settings.email}</p>
        </div>
        <div>
          <p className="text-[11px] tracking-[0.18em] text-navy uppercase">To</p>
          <p className="mt-2 font-medium">{invoice.clientName || "Client"}</p>
          <p className="whitespace-pre-line text-ink-soft">{invoice.clientAddress}</p>
          <p className="text-ink-soft">{invoice.clientEmail}</p>
        </div>
      </div>

      <table className="mt-10 w-full text-sm" style={{ borderCollapse: "separate", borderSpacing: "0 0.35rem" }}>
        <thead>
          <tr className="text-left text-[11px] tracking-[0.18em] text-navy uppercase">
            <th className="pb-3 font-medium">Description</th>
            <th className="pb-3 pr-4 text-right font-medium">Qty</th>
            <th className="pb-3 pr-4 text-right font-medium">Rate</th>
            <th className="pb-3 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lineItems.map((line) => (
            <tr key={line.id} className="border-t border-line">
              <td className="py-3.5 pr-6 leading-relaxed">{line.description}</td>
              <td className="py-3.5 pr-6 text-right font-mono text-[13px] tracking-wide tabular-nums">
                {qtyPhrase(line.qty, line.unit)}
              </td>
              <td className="py-3.5 pr-6 text-right font-mono text-[13px] tracking-wide tabular-nums">
                {money(line.rate, invoice.currency)}
              </td>
              <td className="py-3.5 text-right font-mono text-[13px] tracking-wide tabular-nums">
                {money(lineAmount(line.qty, line.rate), invoice.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-8 flex justify-end">
        <DueBlock invoice={invoice} totals={totals} loose />
      </div>
      {invoice.notes ? <p className="mt-10 max-w-xl text-sm leading-relaxed text-ink-soft">{invoice.notes}</p> : null}
      <Sign sig={sig} />
    </div>
  );
}

function DueBlock({ invoice, totals, loose }: { invoice: Inv; totals: ReturnType<typeof invoiceTotals>; loose?: boolean }) {
  const row = loose ? "flex justify-between gap-16 py-2" : "flex justify-between gap-8 py-1";
  const nums = loose ? "font-mono text-sm tracking-wide tabular-nums" : "tabular-nums";
  return (
    <div className={loose ? "min-w-56 text-sm" : "min-w-48 text-sm"}>
      <div className={row}>
        <span className="text-muted">Subtotal</span>
        <span className={nums}>{money(totals.subtotal, invoice.currency)}</span>
      </div>
      {totals.tax > 0 ? (
        <div className={row}>
          <span className="text-muted">Tax</span>
          <span className={nums}>{money(totals.tax, invoice.currency)}</span>
        </div>
      ) : null}
      {invoice.discount > 0 ? (
        <div className={row}>
          <span className="text-muted">Discount</span>
          <span className={nums}>−{money(invoice.discount, invoice.currency)}</span>
        </div>
      ) : null}
      {totals.paid > 0 ? (
        <div className={row}>
          <span className="text-muted">Paid</span>
          <span className={nums}>−{money(totals.paid, invoice.currency)}</span>
        </div>
      ) : null}
      <div className={loose ? "mt-2 flex justify-between gap-16 border-t border-ink pt-3 font-medium" : "mt-1 flex justify-between gap-8 border-t border-ink pt-2 font-medium"}>
        <span>Amount due</span>
        <span className={nums}>{money(totals.balance, invoice.currency)}</span>
      </div>
    </div>
  );
}

function BidLetter({
  invoice,
  settings,
  totals,
  sig,
}: {
  invoice: Inv;
  settings: Set;
  totals: ReturnType<typeof invoiceTotals>;
  sig?: string;
}) {
  return (
    <div className="flex flex-1 flex-col px-10 py-10">
      <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-5">
        <div>
          <FromLines settings={settings} />
        </div>
        <div className="text-right">
          <p className="text-xs tracking-[0.28em] text-navy uppercase">Bid</p>
          <p className="mt-1 font-mono text-sm">{invoice.number}</p>
          <p className="mt-3 text-xs text-muted">Issued {invoice.issuedOn}</p>
          <p className="text-xs text-muted">Valid until {invoice.dueOn}</p>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-2 gap-8 text-sm">
        <div>
          <p className="text-xs tracking-[0.16em] text-navy uppercase">To</p>
          <p className="mt-1 font-medium">{invoice.clientName || "Client"}</p>
          <p className="whitespace-pre-line text-xs text-muted">{invoice.clientAddress}</p>
          <p className="text-xs text-muted">{invoice.clientEmail}</p>
        </div>
        <div>
          <p className="text-xs tracking-[0.16em] text-navy uppercase">Job</p>
          <p className="mt-1 font-medium">{invoice.jobName || "—"}</p>
          {invoice.jobSite ? <p className="whitespace-pre-line text-xs text-muted">{invoice.jobSite}</p> : null}
        </div>
      </div>

      {invoice.scope ? (
        <div className="mt-8">
          <p className="text-xs tracking-[0.16em] text-navy uppercase">Scope of work</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{invoice.scope}</p>
        </div>
      ) : null}

      <div className="mt-8">
        <p className="text-xs tracking-[0.16em] text-navy uppercase">Price schedule</p>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="border-b border-ink/70 text-left text-xs tracking-[0.14em] text-navy uppercase">
              <th className="py-2 font-medium">Item</th>
              <th className="py-2 text-right font-medium">Qty</th>
              <th className="py-2 text-right font-medium">Rate</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lineItems.map((line) => (
              <tr key={line.id} className="border-b border-line">
                <td className="py-3">{line.description}</td>
                <td className="py-3 text-right tabular-nums">{qtyPhrase(line.qty, line.unit)}</td>
                <td className="py-3 text-right tabular-nums">{money(line.rate, invoice.currency)}</td>
                <td className="py-3 text-right tabular-nums">{money(lineAmount(line.qty, line.rate), invoice.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex justify-end">
          <div className="min-w-48 text-sm">
            {totals.tax > 0 ? (
              <div className="flex justify-between gap-8 py-1">
                <span className="text-muted">Tax</span>
                <span className="tabular-nums">{money(totals.tax, invoice.currency)}</span>
              </div>
            ) : null}
            {invoice.discount > 0 ? (
              <div className="flex justify-between gap-8 py-1">
                <span className="text-muted">Discount</span>
                <span className="tabular-nums">−{money(invoice.discount, invoice.currency)}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-8 border-t border-ink py-2 font-medium">
              <span>This bid</span>
              <span className="tabular-nums">{money(totals.grand, invoice.currency)}</span>
            </div>
          </div>
        </div>
      </div>

      {invoice.exclusions ? (
        <div className="mt-8">
          <p className="text-xs tracking-[0.16em] text-navy uppercase">Not included</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{invoice.exclusions}</p>
        </div>
      ) : null}

      {invoice.notes ? <p className="mt-6 text-sm text-ink-soft">{invoice.notes}</p> : null}

      <p className="mt-8 text-sm">
        This bid is valid until <span className="font-medium">{invoice.dueOn}</span>. It is not an invoice. No payment is
        due unless you accept.
      </p>

      <div className="mt-10 grid grid-cols-2 gap-10 text-sm">
        <div>
          <p className="text-xs tracking-[0.16em] text-muted uppercase">Contractor</p>
          {sig ? (
            <div className="mt-3">
              <img src={sig} alt="" className="h-16 w-40 object-contain object-left" />
            </div>
          ) : (
            <p className="mt-10 border-t border-ink/40 pt-1 text-xs text-muted">Authorized</p>
          )}
        </div>
        <div>
          <p className="text-xs tracking-[0.16em] text-muted uppercase">Acceptance</p>
          {invoice.status === "accepted" ? (
            <p className="mt-3 text-sm">Accepted{invoice.acceptedAt ? ` ${invoice.acceptedAt}` : ""}.</p>
          ) : (
            <>
              <p className="mt-3 text-sm">I accept this bid as written.</p>
              <p className="mt-10 border-t border-ink/40 pt-1 text-xs text-muted">Signature</p>
              <p className="mt-8 border-t border-ink/40 pt-1 text-xs text-muted">Print name / date</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Sign({ sig }: { sig?: string }) {
  if (!sig) return null;
  return (
    <div className="mt-10">
      <p className="text-xs tracking-[0.16em] text-muted uppercase">Authorized</p>
      <img src={sig} alt="" className="mt-2 h-16 w-40 object-contain object-left" />
    </div>
  );
}

function WatermarkHeader() {
  return (
    <div
      className="flex items-center justify-center bg-clay text-clay-fg"
      data-invoice-mark-top=""
      style={{ height: 40, minHeight: 40, maxHeight: 40, overflow: "hidden" }}
    >
      <span className="inline-flex items-end leading-none">
        <img
          src="/mark-light.png"
          alt=""
          width={19}
          height={28}
          className="block shrink-0 select-none object-contain object-left"
          style={{ height: 28, width: 19, maxWidth: 19 }}
        />
        <span className="pb-px text-[13px] font-semibold tracking-[0.16em] uppercase">etterdue</span>
      </span>
    </div>
  );
}

function WatermarkFooter() {
  return (
    <div className="mt-auto w-full bg-clay px-6 py-3 text-center text-clay-fg" data-invoice-mark="" style={{ overflow: "hidden" }}>
      <Mark className="mx-auto" light alt="" style={{ height: 28, maxHeight: 28, width: "auto", margin: "0 auto" }} />
      <p className="mt-1 text-[11px] font-semibold tracking-wide opacity-95">Made on letterdue.com</p>
    </div>
  );
}
