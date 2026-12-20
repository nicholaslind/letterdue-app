import { Wordmark } from "@/components/brand";
import {
  MarkAll,
  MarkDelete,
  MarkDesk,
  MarkEdit,
  MarkLatest,
  MarkNew,
  MarkNudge,
  MarkNudgeAlways,
  MarkNudgeNever,
  MarkPaid,
  MarkPay,
  MarkPdf,
  MarkResend,
  MarkVoid,
} from "@/components/letter-marks";
import { CREAM_TINTS, LETTERHEAD_COLORS, isLightTint } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

const ITEMS: { label: string; mark: () => ReactNode; tone?: "on" | "off" }[] = [
  { label: "PDF", mark: MarkPdf },
  { label: "Pay link", mark: MarkPay },
  { label: "Resend", mark: MarkResend },
  { label: "Mark paid", mark: MarkPaid },
  { label: "Void", mark: MarkVoid },
  { label: "Delete", mark: MarkDelete },
  { label: "Open on desk", mark: MarkDesk },
  { label: "Nudge", mark: MarkNudge },
  { label: "Always", mark: MarkNudgeAlways, tone: "on" },
  { label: "Never", mark: MarkNudgeNever, tone: "off" },
  { label: "New invoice", mark: MarkNew },
  { label: "Edit", mark: MarkEdit },
  { label: "All", mark: MarkAll },
  { label: "Latest", mark: MarkLatest },
];

export function HelpMarks() {
  return (
    <div className="mt-5 rounded-[28px] bg-sheet px-5 py-8 ring-2 ring-clay sm:px-10 sm:py-10">
      <div className="flex flex-col items-center">
        <Wordmark />
        <p className="mt-3 text-[11px] tracking-[0.28em] text-amber uppercase">The desk · The floor · People</p>
      </div>
      <ul className="mt-8 grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-4 sm:gap-x-8">
        {ITEMS.map((item) => {
          const Glyph = item.mark;
          return (
            <li key={item.label} className="flex flex-col items-center gap-2.5">
              <p className="text-center text-[11px] font-semibold tracking-[0.18em] text-clay uppercase">{item.label}</p>
              <span
                className={cn(
                  "letter-mark pointer-events-none",
                  item.tone === "on" && "letter-mark-nudge-on",
                  item.tone === "off" && "letter-mark-nudge-off",
                )}
                style={{ width: "3.5rem", height: "3.5rem" }}
                aria-hidden
              >
                <span className="scale-125">
                  <Glyph />
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const LETTER_SWATCHES: { label: string; hex: string }[] = [
  { label: "Clay", hex: LETTERHEAD_COLORS[0] },
  { label: "Navy", hex: LETTERHEAD_COLORS[1] },
  { label: "Sage", hex: LETTERHEAD_COLORS[2] },
  { label: "Clay deep", hex: LETTERHEAD_COLORS[3] },
  { label: "Amber", hex: LETTERHEAD_COLORS[4] },
  { label: "Ink", hex: LETTERHEAD_COLORS[5] },
  { label: "Umber", hex: LETTERHEAD_COLORS[6] },
  { label: "Slate", hex: LETTERHEAD_COLORS[7] },
  { label: "Olive", hex: LETTERHEAD_COLORS[8] },
  { label: "Walnut", hex: LETTERHEAD_COLORS[9] },
];

const CREAM_SWATCHES: { label: string; hex: string }[] = [
  { label: "Paper", hex: CREAM_TINTS[0] },
  { label: "Raised", hex: CREAM_TINTS[1] },
  { label: "Sunken", hex: CREAM_TINTS[2] },
  { label: "Sheet", hex: CREAM_TINTS[3] },
  { label: "Cream", hex: CREAM_TINTS[4] },
  { label: "Line", hex: CREAM_TINTS[5] },
];

function SwatchGrid({ items }: { items: { label: string; hex: string }[] }) {
  return (
    <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-5 sm:gap-x-6">
      {items.map((item) => (
        <li key={item.hex + item.label} className="flex flex-col items-center gap-2.5">
          <p className="text-center text-[11px] font-semibold tracking-[0.18em] text-clay uppercase">{item.label}</p>
          <span
            className={cn(
              "size-14 rounded-md ring-2",
              isLightTint(item.hex) ? "ring-clay/35" : "ring-ink/20",
            )}
            style={{ background: item.hex }}
            title={item.hex}
            aria-hidden
          />
        </li>
      ))}
    </ul>
  );
}

export function HelpPalette() {
  return (
    <div className="mt-5 rounded-[28px] bg-sheet px-5 py-8 ring-2 ring-clay sm:px-10 sm:py-10">
      <div className="flex flex-col items-center">
        <Wordmark />
        <p className="mt-3 text-[11px] tracking-[0.28em] text-amber uppercase">The palette</p>
      </div>
      <p className="mt-8 text-center text-[11px] font-semibold tracking-[0.18em] text-clay uppercase">Letter tabs</p>
      <div className="mt-4">
        <SwatchGrid items={LETTER_SWATCHES} />
      </div>
      <p className="mt-10 text-center text-[11px] font-semibold tracking-[0.18em] text-clay uppercase">Page wash</p>
      <div className="mt-4">
        <SwatchGrid items={CREAM_SWATCHES} />
      </div>
    </div>
  );
}
