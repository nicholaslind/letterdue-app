import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[1.125rem] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

/** Letter with a folded corner — the PDF. */
export function MarkPdf() {
  return (
    <Glyph>
      <path d="M7 3.8h7.5L18.2 7.6V20.2H7V3.8Z" />
      <path d="M14.5 3.8V7.6h3.7" />
      <path d="M9.4 11.2h5.5M9.4 14.3h5.5M9.4 17.4h3.4" />
    </Glyph>
  );
}

/** Coin with a dollar — copy pay link. */
export function MarkPay() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.2v9.6" />
      <path d="M14.8 9.4c0-1.3-1.2-2.1-2.8-2.1s-2.8.8-2.8 2.1c0 3 5.6 1.2 5.6 4.2 0 1.4-1.2 2.3-2.8 2.3s-2.8-1-2.8-2.3" />
    </Glyph>
  );
}

/** Letter leaving again — resend. */
export function MarkResend() {
  return (
    <Glyph>
      <path d="M4.8 9h9.4L17 11.8V20.2H4.8V9Z" />
      <path d="M14.2 9v2.8H17" />
      <path d="M8.2 5.4c2.6-2.2 6.8-2.2 9.2.3" />
      <path d="M15.4 3.6 18.2 5.8l-2.6.7" />
    </Glyph>
  );
}

/** Letter with the paid stroke. */
export function MarkPaid() {
  return (
    <Glyph>
      <path d="M7 3.8h7.5L18.2 7.6V20.2H7V3.8Z" />
      <path d="M14.5 3.8V7.6h3.7" />
      <path d="M9.1 13.8 11.3 16l4.5-4.8" />
    </Glyph>
  );
}

/** Letter cancelled — void. */
export function MarkVoid() {
  return (
    <Glyph>
      <path d="M7 3.8h7.5L18.2 7.6V20.2H7V3.8Z" />
      <path d="M14.5 3.8V7.6h3.7" />
      <path d="M8.6 17.2 16.6 8.4" />
      <path d="M8.6 14.8 16.6 6" />
    </Glyph>
  );
}

/** Bin — delete. */
export function MarkDelete() {
  return (
    <Glyph>
      <path d="M6.4 8h11.2v12.2H6.4z" />
      <path d="M5 8h14" />
      <path d="M9.2 5.2h5.6L15.6 8H8.4l.8-2.8Z" />
      <path d="M10 11.2v5.6M14 11.2v5.6" />
    </Glyph>
  );
}

/** Desk computer — open on your desk. */
export function MarkDesk() {
  return (
    <Glyph>
      <path d="M5.4 5.4h13.2v9.2H5.4z" />
      <path d="M9.2 17.8h5.6" />
      <path d="M12 14.6v3.2" />
      <path d="M4.4 18.8h15.2" />
    </Glyph>
  );
}

function Alarm() {
  return (
    <>
      <circle cx="12" cy="13.2" r="7.2" />
      <path d="M12 13.2V9.4M12 13.2l3.2 2" />
      <path d="M8.2 4.4 5.6 6.6M15.8 4.4l2.6 2.2" />
      <path d="M7.2 20.6 5.8 22.2M16.8 20.6l1.4 1.6" />
    </>
  );
}

/** Alarm — shop nudge. */
export function MarkNudge() {
  return (
    <Glyph>
      <Alarm />
    </Glyph>
  );
}

/** Alarm ringing — always nudge. */
export function MarkNudgeAlways() {
  return (
    <Glyph>
      <Alarm />
      <path d="M3.2 11.2c0-1.6.6-3 1.6-4.2M20.8 11.2c0-1.6-.6-3-1.6-4.2" />
    </Glyph>
  );
}

/** Alarm cancelled — never nudge. */
export function MarkNudgeNever() {
  return (
    <Glyph>
      <Alarm />
      <path d="M4.4 20.2 19.6 5.2" />
    </Glyph>
  );
}

/** Letter with a plus — new invoice. */
export function MarkNew() {
  return (
    <Glyph>
      <path d="M7 3.8h7.5L18.2 7.6V20.2H7V3.8Z" />
      <path d="M14.5 3.8V7.6h3.7" />
      <path d="M12 11.2v6.2M8.9 14.3h6.2" />
    </Glyph>
  );
}

/** Pencil — edit. */
export function MarkEdit() {
  return (
    <Glyph>
      <path d="M14.8 4.6 19.4 9.2 9.2 19.4H4.6v-4.6L14.8 4.6Z" />
      <path d="M13 6.4 17.6 11" />
    </Glyph>
  );
}

/** Stack of papers — all. */
export function MarkAll() {
  return (
    <Glyph>
      <path d="M7.2 8.2h9.2v11.6H7.2z" />
      <path d="M9 5.8h9.2v2.4" />
      <path d="M10.8 3.6h9.2v2.2" />
    </Glyph>
  );
}

/** Bookmark — latest. */
export function MarkLatest() {
  return (
    <Glyph>
      <path d="M8 3.8h8v16.4l-4-3.4-4 3.4V3.8Z" />
    </Glyph>
  );
}

export function LetterMarkButton({
  mark: Mark,
  label,
  className,
  open,
  pressed,
  hideMobileTip,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  mark: () => ReactNode;
  label: string;
  open?: boolean;
  pressed?: boolean;
  hideMobileTip?: boolean;
}) {
  return (
    <span className={cn("letter-mark-hit", open && "is-open", pressed && "is-pressed", hideMobileTip && "no-mobile-tip")}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed || undefined}
        className={cn("letter-mark", pressed && "letter-mark-pressed", className)}
        onClick={(e) => {
          onClick?.(e);
          if (pressed) e.currentTarget.blur();
        }}
        {...props}
      >
        <Mark />
      </button>
      <span className="letter-tip">{label}</span>
    </span>
  );
}

const RAIL: Record<string, string> = {
  void: "Void",
  paid: "Paid",
  sent: "Sent",
  draft: "Draft",
  accepted: "Accepted",
};

export function StatusRail({ status }: { status: string }) {
  const label = RAIL[status];
  if (!label) return null;
  return (
    <span className={`status-rail status-rail-${status}`} aria-hidden>
      <span>{label}</span>
    </span>
  );
}
