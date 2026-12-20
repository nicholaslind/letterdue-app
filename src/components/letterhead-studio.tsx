import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { InvoicePaper } from "@/components/invoice-paper";
import { PaperStage } from "@/components/paper-stage";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { billToForSlot } from "@/lib/samples";
import { useLetterdue } from "@/lib/store";
import type { Invoice, Letterhead, Settings, TemplateId } from "@/lib/types";
import { DEFAULT_LOGO_PLACE, MAX_LETTERHEADS, applyLetterhead, letterheadLabel } from "@/lib/types";
import { addDaysISO, todayISO } from "@/lib/utils";
import { cn } from "@/lib/utils";

function previewInvoice(settings: Settings, layout: TemplateId, netDays: number, slot: number): Invoice {
  const issued = todayISO();
  const client = billToForSlot(slot);
  return {
    id: "preview",
    number: "INV-1043",
    kind: "invoice",
    status: "sent",
    template: layout,
    issuedOn: issued,
    dueOn: addDaysISO(issued, netDays || 0),
    clientName: client.name,
    clientEmail: client.email,
    clientAddress: client.address,
    lineItems: client.lines.map((line, i) => ({ id: `p${slot}-${i}`, ...line })),
    notes: client.notes,
    salesTaxPct: 0,
    discount: 0,
    currency: settings.currency,
    createdAt: todayISO(),
    updatedAt: todayISO(),
  };
}

export function LetterheadStudio() {
  const settings = useLetterdue((s) => s.settings);
  const addLetterhead = useLetterdue((s) => s.addLetterhead);
  const saveLetterhead = useLetterdue((s) => s.saveLetterhead);
  const selectLetterhead = useLetterdue((s) => s.selectLetterhead);
  const removeLetterhead = useLetterdue((s) => s.removeLetterhead);
  const active = settings.letterheads.find((l) => l.id === settings.activeLetterheadId) ?? settings.letterheads[0];
  const [draft, setDraft] = useState<Letterhead>(active);
  const [placingLogo, setPlacingLogo] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const next = settings.letterheads.find((l) => l.id === settings.activeLetterheadId) ?? settings.letterheads[0];
    setDraft(next);
    setPlacingLogo(false);
  }, [settings.activeLetterheadId]);

  const previewSettings = useMemo(
    () => applyLetterhead({ ...settings, logoDataUrl: draft.logoDataUrl, logoPlace: draft.logoPlace }, draft),
    [settings, draft],
  );

  const setField = <K extends keyof Letterhead>(key: K, value: Letterhead[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
  };

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">Letterheads</h2>
          <p className="text-sm text-muted">
            {settings.isPro
              ? "All 10 slots stay visible. Empty tabs copy this shop when you click them. Preview updates as you type — Save keeps the slot."
              : "One letterhead on Free. Preview updates as you type — Save keeps the slot."}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(settings.isPro ? Array.from({ length: MAX_LETTERHEADS }, (_, i) => i + 1) : [1]).map((slot) => {
          const lh = settings.letterheads.find((row) => row.slot === slot) ?? settings.letterheads[slot - 1];
          if (lh) {
            return (
              <button
                key={lh.id}
                type="button"
                onClick={() => selectLetterhead(lh.id)}
                className={cn(
                  "grid size-12 place-items-center rounded-md text-sm font-medium text-navy-fg ring-2 ring-offset-2 ring-offset-paper",
                  lh.id === draft.id ? "ring-ink" : "ring-transparent",
                )}
                style={{ background: lh.color }}
                title={letterheadLabel(lh)}
              >
                {lh.slot}
              </button>
            );
          }
          return (
            <button
              key={`empty-${slot}`}
              type="button"
              onClick={() => addLetterhead()}
              className="grid size-12 place-items-center rounded-md bg-sheet text-sm font-medium text-clay ring-1 ring-dashed ring-line ring-offset-2 ring-offset-paper hover:bg-cream"
              title={`Add letterhead ${slot}`}
            >
              {slot}
            </button>
          );
        })}
      </div>
      <div className="mt-6 grid min-w-0 items-start gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <div>
            <Label>Slot name</Label>
            <Input
              value={draft.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="Shop, field, estimates…"
            />
          </div>
          <div>
            <Label>Business name</Label>
            <Input value={draft.businessName} onChange={(e) => setField("businessName", e.target.value)} />
          </div>
          <div>
            <Label>Your name</Label>
            <Input value={draft.ownerName} onChange={(e) => setField("ownerName", e.target.value)} />
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" value={draft.email} onChange={(e) => setField("email", e.target.value)} />
          </div>
          <div>
            <Label>Phone</Label>
            <Input value={draft.phone} onChange={(e) => setField("phone", e.target.value)} />
          </div>
          <div>
            <Label>Address</Label>
            <Textarea value={draft.address} onChange={(e) => setField("address", e.target.value)} />
          </div>
          <div>
            <Label>Template</Label>
            <Select
              value={draft.layout}
              onChange={(e) => {
                const layout = e.target.value as TemplateId;
                if ((layout === "ledger" || layout === "bond") && !settings.isPro) {
                  toast("Ledger and Bond are Pro");
                  return;
                }
                setField("layout", layout);
              }}
            >
              <option value="atelier">Atelier — letter</option>
              {settings.isPro ? <option value="letterdue">Letterdue — keep the credit</option> : null}
              <option value="ledger">{settings.isPro ? "Ledger — compact" : "Ledger — Pro"}</option>
              <option value="bond">{settings.isPro ? "Bond — long form" : "Bond — Pro"}</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Net days</Label>
              <DigitField value={draft.netDays ?? 0} onNumber={(n) => setField("netDays", n)} />
              <p className="mt-1 text-xs text-muted">Due {addDaysISO(todayISO(), draft.netDays ?? 0)}</p>
            </div>
            <div>
              <Label>Tax jar %</Label>
              <DigitField value={settings.setAsidePct} onNumber={(n) => useLetterdue.getState().patchSettings({ setAsidePct: n })} />
              <p className="mt-1 text-xs text-muted">Parked from what they pay.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              saveLetterhead(draft);
              setPlacingLogo(false);
              toast.success(`Saved ${draft.name || `letterhead ${draft.slot}`}`);
            }}
          >
            Save letterhead
          </Button>
          {settings.letterheads.length > 1 ? (
            <Button
              variant="danger"
              onClick={() => {
                if (!confirm(`Delete ${draft.name || `letterhead ${draft.slot}`}?`)) return;
                removeLetterhead(draft.id);
                toast.success("Letterhead deleted");
              }}
            >
              Delete letterhead
            </Button>
          ) : null}
          </div>
        </div>
        <div className="min-w-0 lg:sticky lg:top-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs tracking-[0.16em] text-muted uppercase">Live preview</p>
            {settings.isPro ? (
              <div className="flex flex-wrap gap-2">
                <input
                  ref={logoRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 2_000_000) {
                      toast.error("Keep the logo under 2 MB.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      setDraft((d) => ({
                        ...d,
                        logoDataUrl: String(reader.result),
                        logoPlace: d.logoPlace ?? DEFAULT_LOGO_PLACE,
                      }));
                      setPlacingLogo(true);
                    };
                    reader.readAsDataURL(file);
                    e.target.value = "";
                  }}
                />
                <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => logoRef.current?.click()}>
                  {draft.logoDataUrl ? "Change logo" : "Choose logo"}
                </Button>
                {draft.logoDataUrl ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    className="w-fit"
                    onClick={() => {
                      const next = { ...draft, logoDataUrl: undefined, logoPlace: undefined };
                      setDraft(next);
                      saveLetterhead(next);
                      setPlacingLogo(false);
                      toast.success("Logo removed");
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
          <PaperStage>
            <InvoicePaper
              invoice={previewInvoice(
                previewSettings,
                settings.isPro ? draft.layout : "atelier",
                draft.netDays ?? 0,
                draft.slot,
              )}
              settings={previewSettings}
              placeLogo={Boolean(settings.isPro && draft.logoDataUrl && placingLogo)}
              onLogoSelect={draft.logoDataUrl ? () => setPlacingLogo(true) : undefined}
              onLogoPlace={(place) => setField("logoPlace", place)}
              onLogoPlaceEnd={(place) => {
                setDraft((d) => {
                  const next = { ...d, logoPlace: place };
                  saveLetterhead(next);
                  return next;
                });
              }}
            />
          </PaperStage>
        </div>
      </div>
    </section>
  );
}

function DigitField({ value, onNumber }: { value: number; onNumber: (n: number) => void }) {
  const [text, setText] = useState(value ? String(value) : "");
  useEffect(() => {
    setText(value ? String(value) : "");
  }, [value]);
  return (
    <Input
      className="[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      type="text"
      inputMode="numeric"
      value={text}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const v = e.target.value.replace(/\D/g, "");
        setText(v);
        onNumber(v === "" ? 0 : Number(v));
      }}
    />
  );
}
