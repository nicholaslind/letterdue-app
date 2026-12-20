import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, Download, Upload } from "lucide-react";
import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { TideShine } from "@/components/hero-tide";
import { LetterMarkButton, MarkDelete, MarkDesk, MarkPaid, MarkPdf, MarkResend, MarkVoid, StatusRail } from "@/components/letter-marks";
import { NudgeChips } from "@/components/nudge-chips";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import {
  deleteStudioInvoice,
  loadStudioBoard,
  loadStudioLetter,
  patchStudioInvoice,
  recordStudioPayment,
  resendStudioInvoice,
  voidStudioInvoice,
} from "@/lib/billing";
import { downloadFloorCsv, importInvoiceCsv } from "@/lib/invoice-csv";
import { downloadPreparedPdfs, invoicePdfName, pdfFromInvoice } from "@/lib/invoice-pdf";
import { invoiceTotals, money, rowAmount } from "@/lib/money";
import { findClientForInvoice, letterTakesNudge, remindersOf } from "@/lib/reminders";
import { isFloorLetter } from "@/lib/samples";
import { triggerBlobDownload } from "@/lib/save-pdf";
import { sendCurrentInvoiceMail } from "@/lib/send-current-mail";
import { useLetterdue } from "@/lib/store";
import type { ClientRemind, Invoice, ReminderSettings, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ListPager, pageOf } from "@/components/list-pager";

export const Route = createFileRoute("/app/floor")({ component: FloorPage });

type Row = { ownerEmail: string; ownerName: string; invoice: Invoice; shop?: ReminderSettings; nudge?: ClientRemind };

function today() {
  return new Date().toISOString().slice(0, 10);
}

function daysPast(due: string) {
  const t = Date.parse(`${due}T12:00:00`);
  if (!Number.isFinite(t)) return 0;
  return Math.floor((Date.now() - t) / 86_400_000);
}

function collected(invoice: Invoice) {
  if (invoice.kind !== "invoice") return 0;
  if (invoice.status === "void") return 0;
  const t = invoiceTotals(invoice);
  if (invoice.status === "paid" && t.paid <= 0) return t.grand;
  return t.paid;
}

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function growthSeries(rows: Row[]) {
  const byMonth = new Map<string, number>();
  for (const row of rows) {
    const amt = collected(row.invoice);
    if (amt <= 0) continue;
    const day = (row.invoice.paidOn || row.invoice.updatedAt || row.invoice.issuedOn).slice(0, 10);
    const key = day.slice(0, 7);
    byMonth.set(key, (byMonth.get(key) || 0) + amt);
  }
  const now = new Date();
  const keys: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(monthKey(d));
  }
  let run = 0;
  return keys.map((key) => {
    const made = byMonth.get(key) || 0;
    run += made;
    const [y, m] = key.split("-").map(Number);
    const label = new Date(y, (m || 1) - 1, 1).toLocaleString("en-US", { month: "short" });
    return { key, label, made, total: run };
  });
}

function seatName(email: string) {
  return email.split("@")[0] || email;
}

function rowKey(row: Row) {
  return `${row.ownerEmail}:${row.invoice.id}`;
}

function SeatMenu({
  me,
  people,
  who,
  onPick,
}: {
  me: string;
  people: string[];
  who: string;
  onPick: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [needle, setNeedle] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const others = people.filter((email) => email && email !== me);
  const q = needle.trim().toLowerCase();
  const shown = others.filter((email) => {
    if (!q) return true;
    return email.toLowerCase().includes(q) || seatName(email).toLowerCase().includes(q);
  });
  const showEveryone = !q || "everyone".includes(q);
  const showYou = Boolean(me) && (!q || "you".includes(q) || me.toLowerCase().includes(q) || seatName(me).toLowerCase().includes(q));
  const label = who === "all" || !who ? "Everyone" : who === me ? "You" : seatName(who);

  useEffect(() => {
    if (!open) {
      setNeedle("");
      return;
    }
    searchRef.current?.focus();
    const onDoc = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (next: string) => {
    onPick(next);
    setOpen(false);
  };

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Whose desk"
        className={cn(
          "inline-flex h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold ring-1",
          who !== "all"
            ? "bg-clay-deep text-clay-fg ring-clay-deep"
            : "bg-sheet text-clay ring-clay hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep",
        )}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="max-w-[9rem] truncate">{label}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="absolute z-50 mt-1 w-64 rounded-md bg-sheet p-2 shadow-[var(--shadow-sheet)] ring-1 ring-clay">
          <input
            ref={searchRef}
            value={needle}
            onChange={(e) => setNeedle(e.target.value)}
            placeholder="Find a seat"
            className="h-9 w-full rounded-md bg-cream px-2.5 text-sm text-ink ring-1 ring-clay outline-none focus:ring-clay-deep"
          />
          <ul role="listbox" className="mt-1 max-h-60 overflow-auto">
            {showEveryone ? (
              <li>
                <button
                  type="button"
                  className={cn(
                    "flex w-full rounded-md px-3 py-2 text-left text-sm",
                    who === "all" ? "bg-clay-deep text-clay-fg" : "text-ink hover:bg-[#ead4cf]",
                  )}
                  onClick={() => pick("all")}
                >
                  Everyone
                </button>
              </li>
            ) : null}
            {showYou ? (
              <li>
                <button
                  type="button"
                  className={cn(
                    "flex w-full rounded-md px-3 py-2 text-left text-sm",
                    who === me ? "bg-clay-deep text-clay-fg" : "text-ink hover:bg-[#ead4cf]",
                  )}
                  onClick={() => pick(me)}
                >
                  You
                </button>
              </li>
            ) : null}
            {shown.map((email) => (
              <li key={email}>
                <button
                  type="button"
                  className={cn(
                    "flex w-full flex-col rounded-md px-3 py-2 text-left",
                    who === email ? "bg-clay-deep text-clay-fg" : "text-ink hover:bg-[#ead4cf]",
                  )}
                  onClick={() => pick(email)}
                >
                  <span className="text-sm font-medium">{seatName(email)}</span>
                  <span className={cn("text-[11px]", who === email ? "text-clay-fg/80" : "text-muted")}>{email}</span>
                </button>
              </li>
            ))}
            {!showEveryone && !showYou && !shown.length ? (
              <li className="px-3 py-2 text-sm text-muted">No seats match.</li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function FloorPage() {
  const navigate = useNavigate();
  const localInvoices = useLetterdue((s) => s.invoices);
  const droppedInvoiceIds = useLetterdue((s) => s.droppedInvoiceIds);
  const localClients = useLetterdue((s) => s.clients);
  const localSettings = useLetterdue((s) => s.settings);
  const localName = useLetterdue((s) => s.settings.businessName || s.settings.ownerName);
  const recordLocal = useLetterdue((s) => s.recordPayment);
  const voidLocal = useLetterdue((s) => s.voidInvoice);
  const removeLocal = useLetterdue((s) => s.removeInvoice);
  const upsertLocal = useLetterdue((s) => s.upsertInvoice);
  const newInvoice = useLetterdue((s) => s.newInvoice);
  const [me, setMe] = useState("");
  const [role, setRole] = useState<"owner" | "member" | null>(null);
  const [studio, setStudio] = useState<{
    seats: number;
    members: { email: string; role: string }[];
    payoutMode?: "firm" | "each";
    hideFloor?: boolean;
  } | null>(null);
  const [remote, setRemote] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [sort, setSort] = useState("due");
  const [who, setWho] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [pdfId, setPdfId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  const csvRef = useRef<HTMLInputElement>(null);
  const refreshSeq = useRef(0);

  const refresh = useCallback(() => {
    const n = ++refreshSeq.current;
    return loadStudioBoard()
      .then((r) => {
        if (n !== refreshSeq.current) return;
        setMe(r.me);
        setStudio(r.studio);
        setRole(r.studio?.role ?? null);
        setRemote(r.rows);
      })
      .catch(() => {
        if (n !== refreshSeq.current) return;
        setStudio(null);
      })
      .finally(() => {
        if (n === refreshSeq.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    void refresh();
    const tick = window.setInterval(() => void refresh(), 4000);
    const onShow = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    const onNudge = () => void refresh();
    window.addEventListener("letterdue-studio", onNudge);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("letterdue-studio", onNudge);
    };
  }, [refresh]);

  const rows = useMemo(() => {
    const mine: Row[] = me
      ? localInvoices
          .filter((invoice) => !droppedInvoiceIds.includes(invoice.id) && isFloorLetter(invoice))
          .map((invoice) => ({
            ownerEmail: me,
            ownerName: localName || me.split("@")[0],
            invoice,
            shop: remindersOf(localSettings),
            nudge: invoice.remind ?? "shop",
          }))
      : [];
    const map = new Map<string, Row>();
    for (const row of remote) {
      const key = `${row.ownerEmail}:${row.invoice.id}`;
      if (gone.has(key) || droppedInvoiceIds.includes(row.invoice.id)) continue;
      map.set(key, row);
    }
    for (const row of mine) {
      const key = `${row.ownerEmail}:${row.invoice.id}`;
      if (gone.has(key)) continue;
      const other = map.get(key);
      if (!other) {
        map.set(key, row);
        continue;
      }
      const newer = row.invoice.updatedAt > other.invoice.updatedAt ? row : other;
      map.set(key, {
        ...newer,
        invoice: { ...newer.invoice, remind: other.nudge ?? other.invoice.remind ?? row.invoice.remind },
        nudge: other.nudge ?? other.invoice.remind ?? row.nudge ?? row.invoice.remind ?? "shop",
      });
    }
    return [...map.values()];
  }, [remote, localInvoices, droppedInvoiceIds, gone, me, localName, localSettings]);

  const people = useMemo(() => {
    const emails = new Set(rows.map((r) => r.ownerEmail));
    studio?.members.forEach((m) => emails.add(m.email));
    if (me) emails.add(me);
    return [...emails].sort();
  }, [rows, studio, me]);

  const years = useMemo(() => {
    const set = new Set(rows.map((r) => r.invoice.issuedOn.slice(0, 4)));
    set.add(today().slice(0, 4));
    return [...set].sort().reverse();
  }, [rows]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (who !== "all" && row.ownerEmail !== who) return false;
      if (kind !== "all" && row.invoice.kind !== kind) return false;
      if (status !== "all" && row.invoice.status !== status) return false;
      if (yearFilter !== "all" && !row.invoice.issuedOn.startsWith(yearFilter)) return false;
      if (!needle) return true;
      return `${row.invoice.number} ${row.invoice.clientName} ${row.ownerName} ${row.ownerEmail}`.toLowerCase().includes(needle);
    });
    list.sort((a, b) => {
      if (sort === "amount") return invoiceTotals(b.invoice).balance - invoiceTotals(a.invoice).balance || b.invoice.id.localeCompare(a.invoice.id);
      if (sort === "name") return a.invoice.clientName.localeCompare(b.invoice.clientName) || b.invoice.id.localeCompare(a.invoice.id);
      return a.invoice.dueOn.localeCompare(b.invoice.dueOn) || b.invoice.id.localeCompare(a.invoice.id);
    });
    return list;
  }, [rows, q, kind, status, yearFilter, sort, who]);

  useEffect(() => {
    setPage(1);
  }, [q, kind, status, yearFilter, sort, who]);

  const pageCount = Math.max(1, Math.ceil(visible.length / 10));
  const safePage = Math.min(page, pageCount);
  const pageRows = pageOf(visible, safePage);

  const owed = rows
    .filter((r) => r.invoice.kind === "invoice" && r.invoice.status !== "paid" && r.invoice.status !== "void")
    .reduce((s, r) => s + invoiceTotals(r.invoice).balance, 0);
  const overdue = rows
    .filter((r) => {
      const { balance } = invoiceTotals(r.invoice);
      return r.invoice.kind === "invoice" && r.invoice.status !== "paid" && r.invoice.status !== "void" && r.invoice.dueOn < today() && balance > 0;
    })
    .reduce((s, r) => s + invoiceTotals(r.invoice).balance, 0);
  const made = rows.reduce((s, r) => s + collected(r.invoice), 0);
  const series = useMemo(() => growthSeries(rows), [rows]);

  const canEdit = (row: Row) => role === "owner" || row.ownerEmail === me;
  const isOwner = role === "owner";
  const visibleKeys = visible.map(rowKey);
  const allPicked = isOwner && visibleKeys.length > 0 && visibleKeys.every((id) => picked.includes(id));
  const somePicked = isOwner && visibleKeys.some((id) => picked.includes(id));
  const toggleAll = () => {
    setPicked((p) => (allPicked ? p.filter((id) => !visibleKeys.includes(id)) : [...new Set([...p, ...visibleKeys])]));
  };

  const run = async (id: string, fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    setBusy(id);
    try {
      const result = await fn();
      if (!result.ok) {
        toast.error(result.error || "Couldn’t save that.");
        return;
      }
      after?.();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t save that.");
    } finally {
      setBusy(null);
    }
  };

  const markPaid = (row: Row) => {
    const { balance } = invoiceTotals(row.invoice);
    if (balance <= 0) return;
    void run(
      row.invoice.id,
      () => recordStudioPayment({ data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id, amount: balance } }),
      () => {
        if (row.ownerEmail === me) recordLocal(row.invoice.id, balance);
        toast.success(`Marked ${row.invoice.number} paid`);
      },
    );
  };

  const voidRow = (row: Row) => {
    if (!confirm(`Void ${row.invoice.number}? It stays on the floor at $0.`)) return;
    void run(
      row.invoice.id,
      () => voidStudioInvoice({ data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id } }),
      () => {
        if (row.ownerEmail === me) voidLocal(row.invoice.id);
        toast.success(`${row.invoice.number} is void`);
      },
    );
  };

  const deleteRow = (row: Row) => {
    if (!confirm(`Delete ${row.invoice.number}? This cannot be undone.`)) return;
    const key = rowKey(row);
    setGone((g) => new Set(g).add(key));
    void run(
      row.invoice.id,
      () => deleteStudioInvoice({ data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id } }),
      () => {
        if (row.ownerEmail === me) removeLocal(row.invoice.id);
        toast.success("Deleted");
      },
    );
  };

  const deletePicked = () => {
    const chosen = visible.filter((row) => picked.includes(rowKey(row)));
    if (!chosen.length) return;
    if (!confirm(`Delete ${chosen.length} invoices? This cannot be undone.`)) return;
    setGone((g) => {
      const next = new Set(g);
      for (const row of chosen) next.add(rowKey(row));
      return next;
    });
    setPicked([]);
    void (async () => {
      let failed = 0;
      for (const row of chosen) {
        try {
          const result = await deleteStudioInvoice({ data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id } });
          if (!result.ok) {
            failed += 1;
            continue;
          }
          if (row.ownerEmail === me) removeLocal(row.invoice.id);
        } catch {
          failed += 1;
        }
      }
      if (failed) toast.error(`${failed} couldn’t delete. The rest are gone.`);
      else toast.success("Deleted");
      await refresh();
    })();
  };

  const downloadPicked = async () => {
    const chosen = visible.filter((row) => picked.includes(rowKey(row)));
    if (!chosen.length) return;
    setBusy("picked");
    try {
      const items: { invoice: Invoice; settings: Settings }[] = [];
      for (const row of chosen) {
        const letter = await loadStudioLetter({ data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id } });
        if (!letter.ok || !letter.invoice) continue;
        items.push({
          invoice: letter.invoice,
          settings: (letter.settings as Settings) ?? localSettings,
        });
      }
      if (!items.length) {
        toast.error("Couldn’t load those letters.");
        return;
      }
      await downloadPreparedPdfs(items);
      toast.success(items.length > 3 ? "Zip saved" : "PDFs saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t download.");
    } finally {
      setBusy(null);
    }
  };

  const downloadRow = async (row: Row) => {
    setPdfId(row.invoice.id);
    try {
      const letter = await loadStudioLetter({ data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id } });
      if (!letter.ok || !letter.invoice) {
        toast.error("Couldn’t load that letter.");
        return;
      }
      const blob = await pdfFromInvoice(letter.invoice, (letter.settings as Settings) ?? useLetterdue.getState().settings, {
        ignoreLive: true,
      });
      triggerBlobDownload(blob, invoicePdfName(letter.invoice));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t download.");
    } finally {
      setPdfId(null);
    }
  };

  const resendRow = async (row: Row) => {
    const inv = row.invoice;
    if (inv.status === "paid" || inv.status === "void") return;
    if (!inv.clientEmail.includes("@")) {
      toast.error("Add an email on the letter first.");
      return;
    }
    if (inv.lastSentAt) {
      const ago = (Date.now() - new Date(inv.lastSentAt).getTime()) / 86_400_000;
      if (ago < 1 && !confirm("You sent this today. Send it again?")) return;
    }
    setBusy(inv.id);
    try {
      if (row.ownerEmail === me) {
        const to = await sendCurrentInvoiceMail(inv, localSettings);
        upsertLocal({
          ...inv,
          status: inv.status === "draft" ? "sent" : inv.status,
          lastSentAt: new Date().toISOString(),
        });
        toast.success(`Sent to ${to}`);
      } else {
        const result = await resendStudioInvoice({
          data: { ownerEmail: row.ownerEmail, invoiceId: inv.id, origin: window.location.origin },
        });
        if (!result.ok) {
          toast.error(result.error || "Couldn’t send.");
          return;
        }
        toast.success(`Sent to ${result.to}`);
        await refresh();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn’t send.");
    } finally {
      setBusy(null);
    }
  };

  const setRemind = (row: Row, mode: ClientRemind) => {
    const stamp = new Date().toISOString();
    if (row.ownerEmail === me) {
      upsertLocal({ ...row.invoice, remind: mode, updatedAt: stamp });
    }
    setBusy(row.invoice.id);
    setRemote((list) =>
      list.map((item) =>
        item.invoice.id === row.invoice.id && item.ownerEmail === row.ownerEmail
          ? { ...item, nudge: mode, invoice: { ...item.invoice, remind: mode } }
          : item,
      ),
    );
    void patchStudioInvoice({ data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id, remind: mode } })
      .then((r) => {
        if (!r.ok) {
          toast.error(r.error || "Couldn’t save that.");
          return;
        }
        toast.success(mode === "off" ? `Won’t nudge ${row.invoice.number}` : mode === "on" ? `Will nudge ${row.invoice.number}` : `${row.invoice.number} follows the shop`);
        return refresh();
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Couldn’t save that."))
      .finally(() => setBusy(null));
  };

  if (loading) {
    return <p className="px-6 py-16 text-sm text-muted">Loading the floor…</p>;
  }

  if (!studio) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16">
        <p className="text-xs tracking-[0.22em] text-clay uppercase">Studio</p>
        <h1 className="mt-2 font-display text-4xl">The floor is for Studio.</h1>
        <p className="mt-3 text-ink-soft">One bill, five seats, one board of who still owes the firm.</p>
        <Button variant="outline" className="mt-6" asChild>
          <Link to="/pricing">See Studio</Link>
        </Button>
      </div>
    );
  }

  if (studio.payoutMode === "each" && studio.hideFloor) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16">
        <p className="text-xs tracking-[0.22em] text-clay uppercase">Studio</p>
        <h1 className="mt-2 font-display text-4xl">You hid The floor.</h1>
        <p className="mt-3 text-ink-soft">
          Letters already on the board stay there until you or the owner delete them. New ones stay on your desk. Turn
          the toggle back on in Settings if you want the tab again.
        </p>
        <Button variant="outline" className="mt-6" asChild>
          <Link to="/app/account">Settings</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-[0.22em] text-clay uppercase">Studio</p>
          <h1 className="mt-1 font-display text-4xl">The floor.</h1>
          <p className="mt-1 text-sm text-muted">
            Live board. Voided letters drop out of the total. {role === "owner" ? "You can void or delete anyone’s." : "You can void or delete your own."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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
                const result = importInvoiceCsv(text, {
                  invoices: [
                    ...localInvoices,
                    ...rows.map((row) => row.invoice).filter((inv) => !localInvoices.some((mine) => mine.id === inv.id)),
                  ],
                  clients: localClients,
                  newInvoice,
                });
                if (result.empty) {
                  toast.error("No invoices in that CSV. Need a Number or Client column.");
                  return;
                }
                toast.success(
                  `${result.added} added to your desk${result.skipped ? ` · ${result.skipped} already there` : ""}. They show on The floor after sync.`,
                );
                void refresh();
              });
            }}
          />
          <Button
            variant="outline"
            size="sm"
            className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
            onClick={() => csvRef.current?.click()}
          >
            <Upload className="size-4" />
            Import CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
            onClick={() => {
              if (!rows.length) {
                toast.error("No letters to export.");
                return;
              }
              downloadFloorCsv(rows);
              toast.success("Floor CSV saved");
            }}
          >
            <Download className="size-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <section className="relative mt-8 overflow-hidden rounded-2xl bg-[#e2dbcf] text-ink shadow-[var(--shadow-sheet)] ring-1 ring-clay">
        <div className="desk-wash" aria-hidden>
          <TideShine />
        </div>
        <div className="relative z-10 grid gap-8 p-5 sm:p-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-end">
          <div className="min-w-0">
            <p className="text-xs tracking-[0.22em] text-clay uppercase">Total made</p>
            <p className="mt-3 font-display text-4xl leading-tight tracking-tight break-words text-navy tabular-nums sm:text-5xl">
              {money(made)}
            </p>
            <p className="mt-2 text-sm text-muted">Money that’s actually in. Every seat.</p>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-[11px] tracking-[0.16em] text-clay uppercase">
                Growth · {series[series.length - 1]?.key.slice(0, 4)}
              </p>
              <p className="flex gap-3 text-[11px] tracking-[0.12em] text-muted uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-navy" /> This month
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-sm bg-sage" /> All in
                </span>
              </p>
            </div>
            <div className="mt-2 h-44">
              <FloorLines series={series} />
            </div>
          </div>
        </div>
        <dl className="relative z-10 grid border-t border-clay/25 sm:grid-cols-3">
          <div className="min-w-0 px-5 py-4 sm:px-6 sm:py-5">
            <dt className="text-[11px] tracking-[0.16em] text-clay uppercase">The firm is owed</dt>
            <dd className="mt-2 font-display text-2xl leading-tight tracking-tight break-words tabular-nums">{money(owed)}</dd>
          </div>
          <div className="min-w-0 border-t border-clay/25 px-5 py-4 sm:border-t-0 sm:border-l sm:px-6 sm:py-5">
            <dt className="text-[11px] tracking-[0.16em] text-clay uppercase">Overdue</dt>
            <dd className="mt-2 font-display text-2xl leading-tight tracking-tight break-words text-clay tabular-nums">{money(overdue)}</dd>
          </div>
          <div className="min-w-0 border-t border-clay/25 px-5 py-4 sm:border-t-0 sm:border-l sm:px-6 sm:py-5">
            <dt className="text-[11px] tracking-[0.16em] text-clay uppercase">Seats</dt>
            <dd className="mt-2 font-display text-2xl leading-tight tracking-tight break-words tabular-nums">
              {studio.members.length}
              <span className="text-lg text-muted">/{studio.seats}</span>
            </dd>
          </div>
        </dl>
      </section>

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <Input className="mt-0 h-11 max-w-xs" placeholder="Search client, number, seat" value={q} onChange={(e) => setQ(e.target.value)} />
        <SeatMenu me={me} people={people} who={who} onPick={setWho} />
        <Select className="mt-0 w-32" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All kinds</option>
          <option value="invoice">Invoices</option>
          <option value="estimate">Estimates</option>
          <option value="bid">Bids</option>
        </Select>
        <Select className="mt-0 w-28" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All</option>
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
        {isOwner && picked.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="danger" size="sm" onClick={deletePicked}>
              Delete selected
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
              disabled={busy === "picked"}
              onClick={() => void downloadPicked()}
            >
              Download selected
            </Button>
          </div>
        ) : null}
      </div>

      {isOwner && visible.length ? (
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
            {visible.length} invoice{visible.length === 1 ? "" : "s"}
            {picked.length ? ` · ${picked.length} selected` : ""}
          </span>
        </div>
      ) : null}

      <ul className={isOwner && visible.length ? "mt-1 space-y-3" : "mt-6 space-y-3"}>
        {pageRows.map((row) => {
          const t = invoiceTotals(row.invoice);
          const mine = row.ownerEmail === me;
          const open = row.invoice.kind === "invoice" && row.invoice.status !== "paid" && row.invoice.status !== "void" && t.balance > 0;
          const late = open && row.invoice.dueOn < today();
          const edit = canEdit(row);
          return (
            <li
              key={`${row.ownerEmail}:${row.invoice.id}`}
              className={cn(
                "group status-card rounded-xl bg-sheet text-clay ring-1 ring-clay transition-colors",
                `status-${row.invoice.status}`,
              )}
            >
              <StatusRail status={row.invoice.status} />
              <div className="action-row px-4 py-4">
                <div className="action-row-top">
                  <div className="action-row-main flex items-start gap-3">
                    {isOwner ? (
                      <input
                        type="checkbox"
                        className="mt-1 size-4 shrink-0"
                        checked={picked.includes(rowKey(row))}
                        onChange={(e) =>
                          setPicked((p) => {
                            const key = rowKey(row);
                            return e.target.checked ? [...p, key] : p.filter((id) => id !== key);
                          })
                        }
                      />
                    ) : null}
                    <div className="min-w-0">
                    <p className={cn("action-row-title truncate font-medium group-hover:text-clay-fg", row.invoice.status === "void" && "line-through")}>
                      {row.invoice.number} · {row.invoice.clientName || "No client"}
                    </p>
                    {row.invoice.status !== "void" ? (
                      <p className="truncate text-xs text-muted group-hover:text-clay-fg/80">
                        {late
                          ? `${row.invoice.status} · ${daysPast(row.invoice.dueOn)} days late`
                          : `${row.invoice.status} · due ${row.invoice.dueOn}`}
                      </p>
                    ) : null}
                    </div>
                  </div>
                  <p className="action-row-sum">{money(rowAmount(row.invoice), row.invoice.currency)}</p>
                </div>
                <div className="action-row-btns">
                  {mine ? (
                    <LetterMarkButton
                      mark={MarkDesk}
                      label="Open on your desk"
                      onClick={() => void navigate({ to: "/app/invoice/$id", params: { id: row.invoice.id } })}
                    />
                  ) : null}
                  <LetterMarkButton mark={MarkPdf} label="PDF" disabled={pdfId === row.invoice.id} onClick={() => void downloadRow(row)} />
                  {open ? (
                    <LetterMarkButton
                      mark={MarkPaid}
                      label={busy === row.invoice.id ? "Saving…" : "Mark paid"}
                      disabled={busy === row.invoice.id}
                      onClick={() => markPaid(row)}
                    />
                  ) : null}
                  {open && row.invoice.clientEmail.includes("@") && edit ? (
                    <LetterMarkButton
                      mark={MarkResend}
                      label={busy === row.invoice.id ? "Sending…" : "Resend"}
                      disabled={busy === row.invoice.id}
                      onClick={() => void resendRow(row)}
                    />
                  ) : null}
                  {row.invoice.status !== "void" && edit ? (
                    <LetterMarkButton
                      mark={MarkVoid}
                      label="Void"
                      disabled={busy === row.invoice.id}
                      onClick={() => voidRow(row)}
                    />
                  ) : null}
                  {edit ? (
                    <LetterMarkButton
                      mark={MarkDelete}
                      label="Delete"
                      disabled={busy === row.invoice.id}
                      onClick={() => deleteRow(row)}
                    />
                  ) : null}
                  {letterTakesNudge(row.invoice) ? (
                  <NudgeChips
                    value={row.nudge ?? row.invoice.remind ?? "shop"}
                    shop={row.shop ?? remindersOf(localSettings)}
                    frozen={role !== "owner"}
                    disabled={!edit}
                    onPick={(mode) => setRemind(row, mode)}
                  />
                  ) : null}
                </div>
                <p className="mt-1 text-right text-xs text-muted group-hover:text-clay-fg/80">
                  {mine ? "You" : row.ownerEmail}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <ListPager page={safePage} total={visible.length} onPage={setPage} />
      {!visible.length ? (
        <p className="mt-8 text-sm text-muted">Nothing on the floor yet. Send a letter from the desk — drafts stay there until you send.</p>
      ) : null}
    </div>
  );
}

function FloorLines({ series }: { series: { key: string; label: string; made: number; total: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const peak = Math.max(1, ...series.map((s) => s.total));
  const W = 360;
  const H = 148;
  const L = 10;
  const R = 10;
  const T = 14;
  const B = 26;
  const n = series.length;
  const xAt = (i: number) => L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1));
  const yAt = (v: number) => T + (H - T - B) * (1 - v / peak);
  const pts = (key: "made" | "total") => series.map((p, i) => ({ x: xAt(i), y: yAt(p[key]) }));
  const line = (key: "made" | "total") => {
    const p = pts(key);
    if (!p.length) return "";
    let d = `M${p[0].x.toFixed(1)},${p[0].y.toFixed(1)}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i];
      const b = p[i + 1];
      const mx = (a.x + b.x) / 2;
      d += ` C${mx.toFixed(1)},${a.y.toFixed(1)} ${mx.toFixed(1)},${b.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
    }
    return d;
  };
  const pile = line("total");
  const area = pile ? `${pile} L${xAt(n - 1).toFixed(1)},${H - B} L${xAt(0).toFixed(1)},${H - B} Z` : "";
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
        <path d={area} fill="var(--color-sage)" fillOpacity="0.18" />
        <path d={pile} fill="none" stroke="var(--color-sage)" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        <path d={line("made")} fill="none" stroke="var(--color-navy)" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null ? (
          <line x1={xAt(hover)} x2={xAt(hover)} y1={T} y2={H - B} stroke="var(--color-clay)" strokeOpacity="0.28" />
        ) : null}
        {series.map((p, i) => (
          <g key={p.key}>
            <circle cx={xAt(i)} cy={yAt(p.total)} r={hover === i ? 4.5 : 3} fill="var(--color-sage)" />
            <circle cx={xAt(i)} cy={yAt(p.made)} r={hover === i ? 4.5 : 3} fill="var(--color-navy)" />
            <text x={xAt(i)} y={H - 7} textAnchor="middle" fontSize="9" fill="var(--color-muted)">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
      {point ? (
        <div className="pointer-events-none absolute top-1 right-1 rounded-md bg-sheet px-3 py-2 text-sm text-ink ring-1 ring-clay">
          <p className="font-medium">{point.label}</p>
          <p className="tabular-nums text-navy">This month {money(point.made)}</p>
          <p className="tabular-nums">All in {money(point.total)}</p>
        </div>
      ) : null}
    </div>
  );
}
