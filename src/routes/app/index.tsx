import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { LetterMarkButton, MarkAll, MarkDelete, MarkDesk, MarkLatest, MarkNew, MarkPaid, MarkPdf, MarkResend, MarkVoid, StatusRail } from "@/components/letter-marks";
import { NudgeChips } from "@/components/nudge-chips";
import { TideShine } from "@/components/hero-tide";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { downloadDeskCsv, importInvoiceCsv } from "@/lib/invoice-csv";
import { downloadInvoicePdfs, invoicePdfName, pdfFromInvoice } from "@/lib/invoice-pdf";
import { invoiceTotals, jarSplit, money, rowAmount } from "@/lib/money";
import { loadMyStudio, patchStudioInvoice } from "@/lib/billing";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { findClientForInvoice, letterTakesNudge, remindersOf } from "@/lib/reminders";
import { triggerBlobDownload } from "@/lib/save-pdf";
import { invoiceToResend, sendCurrentInvoiceMail } from "@/lib/send-current-mail";
import { startNewInvoice } from "@/lib/start-invoice";
import { useLetterdue } from "@/lib/store";
import { PERSON_COLORS, isLightTint, pickPersonTint, type ClientRemind, type Invoice, type ReminderSettings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ListPager, pageOf } from "@/components/list-pager";

export const Route = createFileRoute("/app/")({ component: Studio });

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function daysSince(iso?: string) {
  if (!iso) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}

function daysPastDue(dueOn: string) {
  const start = new Date(`${dueOn}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.floor((Date.now() - start.getTime()) / 86_400_000));
}

function deskMonthSeries(invoices: Invoice[], year: string, today: string) {
  const keys = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const collected = new Map<string, number>();
  const overdue = new Map<string, number>();
  for (const inv of invoices) {
    if (inv.kind !== "invoice" || inv.status === "void") continue;
    const t = invoiceTotals(inv);
    if (inv.status === "paid") {
      const key = (inv.paidOn || inv.issuedOn).slice(0, 7);
      if (key.startsWith(year)) collected.set(key, (collected.get(key) || 0) + t.grand);
      continue;
    }
    if (t.balance <= 0) continue;
    if (inv.status === "sent" && inv.dueOn < today) {
      const key = inv.dueOn.slice(0, 7);
      if (key.startsWith(year)) overdue.set(key, (overdue.get(key) || 0) + t.balance);
    }
  }
  return keys.map((key) => {
    const month = Number(key.slice(5, 7));
    const label = new Date(Number(year), month - 1, 1).toLocaleString("en-US", { month: "short" });
    return { key, label, collected: collected.get(key) || 0, overdue: overdue.get(key) || 0 };
  });
}

function Studio() {
  const invoices = useLetterdue((s) => s.invoices);
  const settings = useLetterdue((s) => s.settings);
  const clients = useLetterdue((s) => s.clients);
  const removeInvoices = useLetterdue((s) => s.removeInvoices);
  const removeInvoice = useLetterdue((s) => s.removeInvoice);
  const upsertInvoice = useLetterdue((s) => s.upsertInvoice);
  const newInvoice = useLetterdue((s) => s.newInvoice);
  const recordPayment = useLetterdue((s) => s.recordPayment);
  const voidInvoice = useLetterdue((s) => s.voidInvoice);
  const spawnRetainers = useLetterdue((s) => s.spawnRetainers);
  const hasHydrated = useLetterdue((s) => s.hasHydrated);
  const navigate = useNavigate();
  const { user } = useCurrentUserState();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all");
  const [sort, setSort] = useState("due");
  const [yearFilter, setYearFilter] = useState("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [pdfId, setPdfId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const csvRef = useRef<HTMLInputElement>(null);
  const [firmShop, setFirmShop] = useState<ReminderSettings | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const shop = firmShop ?? remindersOf(settings);
  useEffect(() => {
    void loadMyStudio()
      .then((r) => {
        setFirmShop(r.studio?.nudgeFrom === "owner" ? (r.studio.nudgeClock ?? null) : null);
        setLoginEmail(("me" in r && r.me) || r.studio?.ownerEmail || user?.primaryEmail || "");
      })
      .catch(() => setFirmShop(null));
  }, [user?.primaryEmail]);
  const needPro = () => {
    toast.error("Sending and nudges are Pro.");
    void navigate({ to: "/pricing" });
  };

  const today = todayISO();
  const open = invoices.filter((i) => i.kind === "invoice" && i.status !== "paid" && i.status !== "void");
  const outstanding = open.reduce((s, i) => s + invoiceTotals(i).balance, 0);
  const overdue = open
    .filter((i) => i.status === "sent" && i.dueOn < today)
    .reduce((s, i) => s + invoiceTotals(i).balance, 0);
  const year = today.slice(0, 4);
  const collectedYtd = invoices
    .filter((i) => i.status === "paid" && (i.paidOn || i.issuedOn).startsWith(year))
    .reduce((s, i) => s + invoiceTotals(i).grand, 0);
  const jar = jarSplit(collectedYtd, settings.setAsidePct);
  const years = useMemo(() => {
    const set = new Set(invoices.map((i) => i.issuedOn.slice(0, 4)));
    set.add(year);
    return [...set].sort().reverse();
  }, [invoices, year]);
  const chartYear = yearFilter === "all" ? year : yearFilter;
  const series = useMemo(() => deskMonthSeries(invoices, chartYear, today), [invoices, chartYear, today]);

  useEffect(() => {
    if (!hasHydrated) return;
    const n = spawnRetainers();
    if (n) toast.success(`${n} monthly letter${n === 1 ? "" : "s"} on the desk`);
  }, [hasHydrated, spawnRetainers]);

  const rows = useMemo(() => {
    const list = invoices.filter((inv) => {
      if (status !== "all" && inv.status !== status) return false;
      if (kind !== "all" && inv.kind !== kind) return false;
      if (yearFilter !== "all" && !inv.issuedOn.startsWith(yearFilter)) return false;
      const hay = `${inv.number} ${inv.clientName}`.toLowerCase();
      return hay.includes(q.toLowerCase());
    });
    list.sort((a, b) => {
      if (sort === "amount") return invoiceTotals(b).balance - invoiceTotals(a).balance;
      if (sort === "name") return a.clientName.localeCompare(b.clientName);
      return a.dueOn.localeCompare(b.dueOn);
    });
    return list;
  }, [invoices, q, status, kind, sort, yearFilter]);

  useEffect(() => {
    setPage(1);
  }, [q, status, kind, sort, yearFilter]);

  const pageCount = Math.max(1, Math.ceil(rows.length / 10));
  const safePage = Math.min(page, pageCount);
  const pageRows = pageOf(rows, safePage);

  const rowIds = rows.map((r) => r.id);
  const allPicked = rowIds.length > 0 && rowIds.every((id) => picked.includes(id));
  const somePicked = rowIds.some((id) => picked.includes(id));

  const toggleAll = () => {
    setPicked((p) => (allPicked ? p.filter((id) => !rowIds.includes(id)) : [...new Set([...p, ...rowIds])]));
  };

  const owing = clients
    .map((c) => {
      const theirs = invoices.filter((i) => i.clientName.toLowerCase() === c.name.toLowerCase());
      const openOnes = theirs.filter((i) => i.kind === "invoice" && i.status !== "paid" && i.status !== "void");
      const due = openOnes.reduce((s, i) => s + invoiceTotals(i).balance, 0);
      const soonest = [...openOnes].map((i) => i.dueOn).sort()[0] || "9999-99-99";
      const latest = [...theirs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id))[0];
      return { c, due, latest, count: theirs.length, soonest };
    })
    .filter((row) => row.due > 0)
    .sort((a, b) => a.soonest.localeCompare(b.soonest) || b.due - a.due)
    .slice(0, 4);

  const resend = async (inv: Invoice) => {
    if (!settings.isPro) {
      toast.error("Sending from Letterdue is Pro.");
      return;
    }
    const ago = daysSince(inv.lastSentAt);
    if (ago !== null && ago < 1 && !confirm("You sent this today. Send it again?")) return;
    setSendingId(inv.id);
    try {
      const to = await sendCurrentInvoiceMail(inv, settings);
      upsertInvoice({
        ...inv,
        status: inv.status === "draft" ? "sent" : inv.status,
        lastSentAt: new Date().toISOString(),
      });
      toast.success(`Sent to ${to}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t send.");
    } finally {
      setSendingId(null);
    }
  };

  const resendClient = (name: string) => {
    const inv = invoiceToResend(invoices, name);
    if (!inv) {
      toast.error("No open invoice with an email for that name.");
      return;
    }
    void resend(inv);
  };

  const setRemind = (inv: Invoice, mode: ClientRemind) => {
    if (!settings.isPro) {
      needPro();
      return;
    }
    upsertInvoice({ ...inv, remind: mode });
    toast.success(mode === "off" ? `Won’t nudge ${inv.number}` : mode === "on" ? `Will nudge ${inv.number}` : `${inv.number} follows the shop`);
    const email = loginEmail || user?.primaryEmail?.trim();
    if (email) {
      void patchStudioInvoice({ data: { ownerEmail: email, invoiceId: inv.id, remind: mode } }).catch(() => undefined);
    }
    window.dispatchEvent(new Event("letterdue-studio"));
  };

  const downloadOne = async (inv: Invoice) => {
    setPdfId(inv.id);
    try {
      const blob = await pdfFromInvoice(inv, settings);
      triggerBlobDownload(blob, invoicePdfName(inv));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t download.");
    } finally {
      setPdfId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {settings.isPro ? (
        <div className="mb-3 flex justify-end gap-2">
          <input
            ref={csvRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              void file.text().then((text) => {
                const result = importInvoiceCsv(text, { invoices, clients, newInvoice });
                if (result.empty) {
                  toast.error("No invoices in that CSV. Need a Number or Client column.");
                  return;
                }
                toast.success(
                  `${result.added} added${result.skipped ? ` · ${result.skipped} already on the desk` : ""}.`,
                );
              });
            }}
          />
          <Button
            size="sm"
            variant="outline"
            className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
            onClick={() => csvRef.current?.click()}
          >
            <Upload className="size-4" />
            Import CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
            onClick={() => {
              if (!invoices.length) {
                toast.error("No letters to export.");
                return;
              }
              downloadDeskCsv(invoices);
              toast.success("Desk CSV saved");
            }}
          >
            <Download className="size-4" />
            Export CSV
          </Button>
        </div>
      ) : null}
      <section className="relative overflow-hidden rounded-2xl bg-[#e2dbcf] text-ink shadow-[var(--shadow-sheet)] ring-1 ring-clay">
        <DeskWash />
        <div className="relative z-10 grid gap-8 p-5 sm:p-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-end">
          <div className="min-w-0">
            <p className="text-xs tracking-[0.22em] text-clay uppercase">The tab</p>
            <p className="mt-3 font-display text-4xl leading-tight tracking-tight break-words text-clay tabular-nums sm:text-5xl">
              {money(outstanding, settings.currency)}
            </p>
            <p className="mt-2 text-sm text-muted">Who owes you. Open invoices only.</p>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[11px] tracking-[0.16em] text-clay uppercase">In vs late · {chartYear}</p>
              <p className="flex gap-3 text-[11px] tracking-[0.12em] text-muted uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-navy" /> In
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-clay" /> Late
                </span>
              </p>
            </div>
            <div className="mt-2 h-44">
              <DeskLines series={series} currency={settings.currency} />
            </div>
          </div>
        </div>
        <dl className="relative z-10 grid border-t border-clay/25 sm:grid-cols-3">
          <div className="min-w-0 px-5 py-4 sm:px-6 sm:py-5">
            <dt className="text-[11px] tracking-[0.16em] text-clay uppercase">Overdue</dt>
            <dd className="mt-2 font-display text-2xl leading-tight tracking-tight break-words text-clay tabular-nums">
              {money(overdue, settings.currency)}
            </dd>
          </div>
          <div className="min-w-0 border-t border-clay/25 px-5 py-4 sm:border-t-0 sm:border-l sm:px-6 sm:py-5">
            <dt className="text-[11px] tracking-[0.16em] text-clay uppercase">Collected {year}</dt>
            <dd className="mt-2 font-display text-2xl leading-tight tracking-tight break-words tabular-nums">
              {money(collectedYtd, settings.currency)}
            </dd>
          </div>
          <div className="min-w-0 border-t border-clay/25 px-5 py-4 sm:border-t-0 sm:border-l sm:px-6 sm:py-5">
            <dt className="text-[11px] tracking-[0.16em] text-clay uppercase">Jar</dt>
            <dd className="mt-2 font-display text-2xl leading-tight tracking-tight break-words tabular-nums">
              {money(jar.reserved, settings.currency)}
            </dd>
            <p className="mt-2 text-xs text-muted">
              {settings.setAsidePct ? `${settings.setAsidePct}% of collected this year.` : "Set a tax jar % in the office."}
            </p>
          </div>
        </dl>
      </section>

      {owing.length ? (
        <section className="mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-xl">Clients with a balance</h2>
            <p className="text-xs text-muted">Four at a time. Past due first.</p>
          </div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {owing.map(({ c, due, latest, count, soonest }) => {
              const late = soonest < today;
              const nudge = invoiceToResend(invoices, c.name);
              const canNudge = Boolean(nudge && settings.isPro && nudge.clientEmail.includes("@"));
              const tint =
                c.tint && PERSON_COLORS.some((color) => color.toLowerCase() === c.tint!.toLowerCase())
                  ? c.tint
                  : pickPersonTint(clients.map((row) => row.tint || ""));
              return (
                <li
                  key={c.id}
                  className={cn("people-card group rounded-lg p-3 ring-1 ring-clay", isLightTint(tint) && "is-light")}
                  style={{ ["--person-tint" as string]: tint }}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-medium">{c.name}</p>
                    <p className="shrink-0 text-sm tabular-nums">{money(due, settings.currency)}</p>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted">
                    {count} invoice{count === 1 ? "" : "s"}
                    {late ? ` · ${daysPastDue(soonest)}d late` : ` · due ${soonest}`}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {latest ? (
                      <LetterMarkButton
                        mark={MarkLatest}
                        label="Latest"
                        onClick={() => void navigate({ to: "/app/invoice/$id", params: { id: latest.id } })}
                      />
                    ) : null}
                    <LetterMarkButton
                      mark={MarkAll}
                      label="All"
                      onClick={() => void navigate({ to: "/app/clients", search: { open: c.id } })}
                    />
                    <LetterMarkButton
                      mark={MarkNew}
                      label="New invoice"
                      onClick={() => {
                        void startNewInvoice({ clientName: c.name, clientEmail: c.email, clientAddress: c.address }).then((inv) => {
                          void navigate({ to: "/app/invoice/$id", params: { id: inv.id } });
                        });
                      }}
                    />
                    {canNudge && nudge ? (
                      <LetterMarkButton
                        mark={MarkResend}
                        label={sendingId === nudge.id ? "Sending…" : "Resend"}
                        disabled={sendingId === nudge.id}
                        onClick={() => void resendClient(c.name)}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Input className="mt-0 max-w-xs" placeholder="Search name or number" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="mt-0 w-32" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All kinds</option>
          <option value="invoice">Invoices</option>
          <option value="estimate">Estimates</option>
          <option value="bid">Bids</option>
        </Select>
        <Select className="mt-0 w-28" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="accepted">Accepted</option>
          <option value="paid">Paid</option>
          <option value="void">Void</option>
        </Select>
        <Select className="mt-0 w-28" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
          <option value="all">All years</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Select>
        <Select className="mt-0 w-28" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="due">Due</option>
          <option value="amount">Amount</option>
          <option value="name">Name</option>
        </Select>
        {picked.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                if (confirm(`Delete ${picked.length} invoices?`)) {
                  removeInvoices(picked);
                  setPicked([]);
                  toast.success("Deleted");
                }
              }}
            >
              Delete selected
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
              onClick={() => {
                void (async () => {
                  const chosen = invoices.filter((i) => picked.includes(i.id));
                  try {
                    await downloadInvoicePdfs(chosen, settings);
                    toast.success(chosen.length > 3 ? "Zip saved" : "PDFs saved");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Couldn’t download.");
                  }
                })();
              }}
            >
              Download selected
            </Button>
          </div>
        ) : null}
        <div className="ml-auto flex flex-wrap gap-2">
          <LetterMarkButton
            mark={MarkNew}
            label="New invoice"
            className="letter-mark-lg"
            onClick={() => void navigate({ to: "/app/invoice/new" })}
          />
        </div>
      </div>

      {rows.length ? (
        <div className="mt-4 flex items-center gap-3 px-1 py-2 text-sm text-muted">
          <input
            type="checkbox"
            className="size-4"
            checked={allPicked}
            ref={(el) => {
              if (el) el.indeterminate = somePicked && !allPicked;
            }}
            onChange={toggleAll}
            aria-label="Select all invoices"
          />
          <button type="button" className="font-medium text-ink hover:underline" onClick={toggleAll}>
            {allPicked ? "Unselect all" : "Select all"}
          </button>
          <span>
            {rows.length} invoice{rows.length === 1 ? "" : "s"}
            {picked.length ? ` · ${picked.length} selected` : ""}
          </span>
        </div>
      ) : null}

      <ul className="mt-1 space-y-3">
        {pageRows.map((inv) => {
          const { balance } = invoiceTotals(inv);
          const openInv = inv.kind === "invoice" && inv.status !== "paid" && inv.status !== "void" && balance > 0;
          const late = openInv && inv.dueOn < today;
          const hasMail = inv.clientEmail.includes("@");
          const canResend =
            hasMail &&
            inv.status !== "paid" &&
            inv.status !== "void" &&
            inv.status !== "accepted" &&
            (inv.status === "sent" || Boolean(inv.lastSentAt) || inv.status === "draft") &&
            (inv.kind === "invoice" ? openInv : true);
          const ago = daysSince(inv.lastSentAt);
          const person = findClientForInvoice(inv, clients);
          const remind = inv.remind ?? person?.remind ?? "shop";
          const busy = sendingId === inv.id;
          return (
            <li
              key={inv.id}
              className={cn(
                "group status-card rounded-xl bg-sheet text-clay ring-1 ring-clay transition-colors",
                `status-${inv.status}`,
              )}
            >
              <StatusRail status={inv.status} />
              <div className="action-row px-4 py-4">
                <div className="action-row-top">
                  <div className="action-row-main flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0"
                      checked={picked.includes(inv.id)}
                      onChange={(e) =>
                        setPicked((p) => (e.target.checked ? [...p, inv.id] : p.filter((id) => id !== inv.id)))
                      }
                    />
                    <div className="min-w-0">
                      <p className={cn("action-row-title truncate font-medium group-hover:text-clay-fg", inv.status === "void" && "line-through")}>
                        {inv.clientName || "No client"}
                      </p>
                      <p className="truncate text-xs text-muted group-hover:text-clay-fg/80">
                        {inv.number} · {inv.kind}
                        {inv.status === "void"
                          ? ""
                          : late
                            ? ` · ${inv.status} · ${daysPastDue(inv.dueOn)} days late`
                            : ` · ${inv.status} · ${inv.kind === "bid" ? "valid" : "due"} ${inv.dueOn}`}
                        {inv.repeat === "month" ? " · monthly" : ""}
                        {ago !== null ? ` · sent ${ago === 0 ? "today" : `${ago}d ago`}` : ""}
                      </p>
                    </div>
                  </div>
                  <p className="action-row-sum">{money(rowAmount(inv), inv.currency)}</p>
                </div>
                <div className="action-row-btns">
                  <LetterMarkButton
                    mark={MarkDesk}
                    label="Open on your desk"
                    onClick={() => void navigate({ to: "/app/invoice/$id", params: { id: inv.id } })}
                  />
                  <LetterMarkButton mark={MarkPdf} label="PDF" disabled={pdfId === inv.id} onClick={() => void downloadOne(inv)} />
                  {openInv ? (
                    <LetterMarkButton
                      mark={MarkPaid}
                      label="Mark paid"
                      disabled={busy}
                      onClick={() => {
                        recordPayment(inv.id, balance);
                        toast.success(`Marked ${inv.number} paid`);
                      }}
                    />
                  ) : null}
                  {inv.status !== "void" ? (
                    <LetterMarkButton
                      mark={MarkVoid}
                      label="Void"
                      disabled={busy}
                      onClick={() => {
                        if (!confirm(`Void ${inv.number}? It stays on the desk at $0.`)) return;
                        voidInvoice(inv.id);
                        toast.success(`${inv.number} is void`);
                      }}
                    />
                  ) : null}
                  <LetterMarkButton
                    mark={MarkDelete}
                    label="Delete"
                    disabled={busy}
                    onClick={() => {
                      if (!confirm(`Delete ${inv.number}? This cannot be undone.`)) return;
                      removeInvoice(inv.id);
                      setPicked((p) => p.filter((id) => id !== inv.id));
                      toast.success("Deleted");
                    }}
                  />
                  {canResend ? (
                    <LetterMarkButton
                      mark={MarkResend}
                      label={busy ? "Sending…" : settings.isPro ? "Resend" : "Resend · Pro"}
                      disabled={busy}
                      onClick={() => {
                        if (!settings.isPro) {
                          needPro();
                          return;
                        }
                        void resend(inv);
                      }}
                    />
                  ) : null}
                  {letterTakesNudge(inv) ? (
                  <NudgeChips
                    value={remind}
                    shop={shop}
                    frozen={Boolean(firmShop)}
                    locked={!settings.isPro}
                    onPick={(mode) => setRemind(inv, mode)}
                    onLock={needPro}
                  />
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <ListPager page={safePage} total={rows.length} onPage={setPage} />
    </div>
  );
}

function DeskWash() {
  return (
    <div className="desk-wash" aria-hidden>
      <TideShine />
    </div>
  );
}

function DeskLines({
  series,
  currency,
}: {
  series: { key: string; label: string; collected: number; overdue: number }[];
  currency: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const peak = Math.max(1, ...series.map((s) => Math.max(s.collected, s.overdue)));
  const W = 360;
  const H = 148;
  const L = 10;
  const R = 10;
  const T = 14;
  const B = 26;
  const n = series.length;
  const xAt = (i: number) => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1));
  const yAt = (v: number) => T + (H - T - B) * (1 - v / peak);
  const path = (key: "collected" | "overdue") =>
    series.map((p, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(p[key]).toFixed(1)}`).join(" ");
  const area = `${path("collected")} L${xAt(n - 1).toFixed(1)},${H - B} L${xAt(0).toFixed(1)},${H - B} Z`;
  const point = hover !== null ? series[hover] : null;

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let dist = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(xAt(i) - px);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    setHover(best);
  };

  return (
    <div className="relative h-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <path d={area} fill="var(--color-navy)" fillOpacity="0.12" />
        <path d={path("collected")} fill="none" stroke="var(--color-navy)" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        <path d={path("overdue")} fill="none" stroke="var(--color-clay)" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null ? (
          <line x1={xAt(hover)} x2={xAt(hover)} y1={T} y2={H - B} stroke="var(--color-clay)" strokeOpacity="0.28" />
        ) : null}
        {series.map((p, i) => (
          <g key={p.key}>
            <circle cx={xAt(i)} cy={yAt(p.collected)} r={hover === i ? 4.5 : 3} fill="var(--color-navy)" />
            <circle cx={xAt(i)} cy={yAt(p.overdue)} r={hover === i ? 4.5 : 3} fill="var(--color-clay)" />
            <text x={xAt(i)} y={H - 7} textAnchor="middle" fontSize="9" fill="var(--color-muted)">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
      {point ? (
        <div className="pointer-events-none absolute top-1 right-1 rounded-md bg-sheet px-3 py-2 text-sm text-ink ring-1 ring-clay">
          <p className="font-medium">{point.label}</p>
          <p className="tabular-nums">Collected {money(point.collected, currency)}</p>
          <p className="tabular-nums text-clay">Late {money(point.overdue, currency)}</p>
        </div>
      ) : null}
    </div>
  );
}
