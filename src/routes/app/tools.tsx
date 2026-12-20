import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { money } from "@/lib/money";
import { startNewInvoice } from "@/lib/start-invoice";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/tools")({ component: ToolsPage });

type Tab = "rate" | "bid" | "late" | "raise";

const TABS: { id: Tab; label: string; line: string }[] = [
  { id: "rate", label: "Rate", line: "Take-home first. The number is the rate, not a hope." },
  { id: "bid", label: "Bid", line: "Hours × the rate. Buffer. Then send a bid — not a bill." },
  { id: "late", label: "Late", line: "What’s still due, how many days, a fair fee." },
  { id: "raise", label: "Raise", line: "A percent. A date. A paragraph you can send." },
];

function ToolsPage() {
  const [tab, setTab] = useState<Tab>("rate");
  const [hourly, setHourly] = useState(0);
  const meta = TABS.find((t) => t.id === tab)!;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <p className="text-xs font-medium tracking-[0.22em] text-clay uppercase">Desk tools</p>
      <h1 className="mt-2 font-display text-5xl tracking-tight">The workshop.</h1>
      <p className="mt-3 max-w-xl text-ink-soft">{meta.line}</p>

      <div className="mt-8 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "inline-flex h-11 items-center rounded-md px-4 text-sm font-semibold ring-1",
              tab === item.id
                ? "bg-clay-deep text-clay-fg ring-clay-deep"
                : "bg-sheet text-clay ring-clay hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {tab === "rate" ? <RatePanel onHourly={setHourly} /> : null}
        {tab === "bid" ? <BidPanel hourly={hourly} /> : null}
        {tab === "late" ? <LatePanel /> : null}
        {tab === "raise" ? <RaisePanel hourly={hourly} /> : null}
      </div>
    </div>
  );
}

function RatePanel({ onHourly }: { onHourly: (n: number) => void }) {
  const [takeHome, setTakeHome] = useState(80000);
  const [weeksOff, setWeeksOff] = useState(4);
  const [billable, setBillable] = useState(25);
  const [hoursInDay, setHoursInDay] = useState(6);
  const [tax, setTax] = useState(30);
  const weeks = Math.max(1, 52 - weeksOff);
  const hours = weeks * billable;
  const gross = tax >= 100 ? takeHome : takeHome / (1 - tax / 100);
  const rate = hours ? gross / hours : 0;
  const day = rate * hoursInDay;
  const week = rate * billable;
  useEffect(() => {
    onHourly(rate);
  }, [rate, onHourly]);

  return (
    <Split
      sheet={
        <>
          <Field label="Take-home you want this year" hint="After tax. What you keep.">
            <Num value={takeHome} onChange={setTakeHome} />
          </Field>
          <Field label="Weeks off" hint="Vacation, sick, the week the work dries up.">
            <Num value={weeksOff} onChange={setWeeksOff} />
          </Field>
          <Field label="Billable hours / week" hint="Not 40. Admin eats the rest.">
            <Num value={billable} onChange={setBillable} />
          </Field>
          <Field label="Hours in a billable day" hint="For the day rate.">
            <Num value={hoursInDay} onChange={setHoursInDay} />
          </Field>
          <Field label="Tax / set-aside %" hint="Same jar as on the invoice.">
            <Num value={tax} onChange={setTax} />
          </Field>
        </>
      }
      rail={
        <>
          <p className="text-xs tracking-[0.2em] uppercase opacity-70">Hourly</p>
          <p className="mt-2 font-display text-6xl tabular-nums leading-none">{money(rate)}</p>
          <p className="mt-6 text-sm opacity-80">Day · {hoursInDay} hrs</p>
          <p className="font-display text-3xl tabular-nums">{money(day)}</p>
          <p className="mt-4 text-sm opacity-80">Week</p>
          <p className="font-display text-3xl tabular-nums">{money(week)}</p>
          <div className="mt-8 border-t border-navy-fg/20 pt-4 text-sm opacity-80">
            <p>{hours} billable hours this year</p>
            <p className="mt-1">
              {money(gross)} to invoice so {money(takeHome)} lands.
            </p>
          </div>
        </>
      }
    />
  );
}

function BidPanel({ hourly }: { hourly: number }) {
  const navigate = useNavigate();
  const [hours, setHours] = useState(40);
  const [rate, setRate] = useState(hourly > 0 ? Math.round(hourly) : 125);
  const [buffer, setBuffer] = useState(20);
  const [revHours, setRevHours] = useState(4);
  const labor = hours * rate;
  const padded = labor * (1 + Math.max(0, buffer) / 100);
  const revisions = revHours * rate;
  const total = padded + revisions;

  return (
    <Split
      sheet={
        <>
          <Field label="Hours for the job" hint="Real hours, not the optimistic ones.">
            <Num value={hours} onChange={setHours} />
          </Field>
          <Field label="Hourly" hint={hourly > 0 ? `Rate tab says ${money(hourly)}.` : "Or pick a number."}>
            <Num value={rate} onChange={setRate} />
          </Field>
          {hourly > 0 ? (
            <button type="button" className="text-sm text-clay underline" onClick={() => setRate(Math.round(hourly))}>
              Use {money(hourly)} from Rate
            </button>
          ) : null}
          <Field label="Buffer %" hint="Scope creep, email, the extra round they swore they wouldn’t need.">
            <Num value={buffer} onChange={setBuffer} />
          </Field>
          <Field label="Revision hours" hint="Zero if the bid is locked.">
            <Num value={revHours} onChange={setRevHours} />
          </Field>
        </>
      }
      rail={
        <>
          <p className="text-xs tracking-[0.2em] uppercase opacity-70">Bid</p>
          <p className="mt-2 font-display text-6xl tabular-nums leading-none">{money(total)}</p>
          <ul className="mt-6 space-y-2 text-sm opacity-90">
            <li className="flex justify-between gap-4">
              <span>Labor</span>
              <span className="tabular-nums">{money(labor)}</span>
            </li>
            <li className="flex justify-between gap-4">
              <span>Buffer {buffer}%</span>
              <span className="tabular-nums">{money(padded - labor)}</span>
            </li>
            <li className="flex justify-between gap-4">
              <span>Revisions</span>
              <span className="tabular-nums">{money(revisions)}</span>
            </li>
          </ul>
          <p className="mt-8 border-t border-navy-fg/20 pt-4 text-sm opacity-80">
            Put {money(total)} on a bid. Not {money(labor)} and a prayer.
          </p>
          <Button
            className="mt-4 mb-10"
            variant="secondary"
            onClick={() => {
              void startNewInvoice({
                kind: "bid",
                lineItems: [
                  { id: crypto.randomUUID(), description: "Labor", qty: hours, rate, unit: "hr" },
                  ...(buffer > 0
                    ? [{ id: crypto.randomUUID(), description: `Buffer ${buffer}%`, qty: 1, rate: padded - labor }]
                    : []),
                  ...(revHours > 0
                    ? [{ id: crypto.randomUUID(), description: "Revisions", qty: revHours, rate, unit: "hr" as const }]
                    : []),
                ],
              }).then((inv) => {
                toast.success("Bid opened. Add the job and the scope.");
                void navigate({ to: "/app/invoice/$id", params: { id: inv.id } });
              });
            }}
          >
            Start a bid with this number
          </Button>
        </>
      }
    />
  );
}

function LatePanel() {
  const [balance, setBalance] = useState(1200);
  const [days, setDays] = useState(14);
  const [pct, setPct] = useState(1.5);
  const [flat, setFlat] = useState(0);
  const months = Math.max(0, days) / 30;
  const percentFee = balance * (Math.max(0, pct) / 100) * months;
  const fee = Math.max(0, flat) + percentFee;
  const total = balance + fee;

  return (
    <Split
      sheet={
        <>
          <Field label="Amount still due" hint="What’s on the invoice, not the original if they paid some.">
            <Num value={balance} onChange={setBalance} />
          </Field>
          <Field label="Days past due" hint="Today minus the due date.">
            <Num value={days} onChange={setDays} />
          </Field>
          <Field label="% per 30 days" hint="1.5 is a common, boring number. Put it in your terms first.">
            <Num value={pct} onChange={setPct} step />
          </Field>
          <Field label="Flat fee" hint="Optional. Zero is fine.">
            <Num value={flat} onChange={setFlat} />
          </Field>
        </>
      }
      rail={
        <>
          <p className="text-xs tracking-[0.2em] uppercase opacity-70">Late fee</p>
          <p className="mt-2 font-display text-6xl tabular-nums leading-none">{money(fee)}</p>
          <p className="mt-6 text-sm opacity-80">New total</p>
          <p className="font-display text-3xl tabular-nums">{money(total)}</p>
          <p className="mt-8 border-t border-navy-fg/20 pt-4 text-sm opacity-80">
            Add a line: Late fee — {days} days past due. Only if the letter already said you would.
          </p>
        </>
      }
    />
  );
}

function RaisePanel({ hourly }: { hourly: number }) {
  const [current, setCurrent] = useState(hourly > 0 ? Math.round(hourly) : 125);
  const [bump, setBump] = useState(10);
  const [dayHours, setDayHours] = useState(6);
  const [when, setWhen] = useState("January 1");
  const next = current * (1 + Math.max(0, bump) / 100);
  const letter = useMemo(() => {
    return `Starting ${when}, my rate for new work is ${money(next)} an hour. Work already scoped stays at ${money(current)}. Happy to talk through anything already on the calendar.`;
  }, [when, next, current]);

  return (
    <Split
      sheet={
        <>
          <Field label="Current hourly" hint={hourly > 0 ? `Rate tab says ${money(hourly)}.` : "What they pay now."}>
            <Num value={current} onChange={setCurrent} />
          </Field>
          {hourly > 0 ? (
            <button type="button" className="text-sm text-clay underline" onClick={() => setCurrent(Math.round(hourly))}>
              Use {money(hourly)} from Rate
            </button>
          ) : null}
          <Field label="Raise %" hint="10 is a quiet year. 20 is a conversation.">
            <Num value={bump} onChange={setBump} />
          </Field>
          <Field label="Hours in a day" hint="So you can quote the new day rate too.">
            <Num value={dayHours} onChange={setDayHours} />
          </Field>
          <Field label="When it starts" hint="A real date. Not ‘soon.’">
            <Input className="mt-0 font-mono text-lg" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
        </>
      }
      rail={
        <>
          <p className="text-xs tracking-[0.2em] uppercase opacity-70">New hourly</p>
          <p className="mt-2 font-display text-6xl tabular-nums leading-none">{money(next)}</p>
          <p className="mt-6 text-sm opacity-80">New day · {dayHours} hrs</p>
          <p className="font-display text-3xl tabular-nums">{money(next * dayHours)}</p>
          <p className="mt-8 border-t border-navy-fg/20 pt-4 text-sm opacity-80">{letter}</p>
          <Button
            className="mt-4 w-full bg-sheet text-clay hover:bg-cream"
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(letter).then(
                () => toast.success("Copied"),
                () => toast.error("Couldn’t copy"),
              );
            }}
          >
            Copy the paragraph
          </Button>
        </>
      }
    />
  );
}

function Split({ sheet, rail }: { sheet: ReactNode; rail: ReactNode }) {
  return (
    <div className="grid gap-6 pb-16 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-5 rounded-2xl bg-sheet p-6 shadow-[var(--shadow-sheet)] ring-1 ring-clay/25">{sheet}</div>
      <aside className="rounded-2xl bg-clay-deep px-6 py-8 text-clay-fg lg:sticky lg:top-4">{rail}</aside>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <Label className="text-sm text-ink">{label}</Label>
      <p className="text-xs text-muted">{hint}</p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Num({ value, onChange, step }: { value: number; onChange: (n: number) => void; step?: boolean }) {
  return (
    <Input
      type="number"
      step={step ? "0.1" : "1"}
      className="mt-0 font-mono text-lg"
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}
