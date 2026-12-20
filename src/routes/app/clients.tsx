import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { LetterMarkButton, MarkAll, MarkEdit, MarkLatest, MarkNew, MarkResend } from "@/components/letter-marks";
import { NudgeChips } from "@/components/nudge-chips";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loadMyStudio, loadStudioBoard, patchStudioInvoice } from "@/lib/billing";
import { invoicePdfName, pdfFromInvoice } from "@/lib/invoice-pdf";
import { invoiceTotals, money, rowAmount } from "@/lib/money";
import { triggerBlobDownload } from "@/lib/save-pdf";
import { startNewInvoice } from "@/lib/start-invoice";
import { useLetterdue } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ListPager, pageOf } from "@/components/list-pager";
import type { Client, Invoice, ReminderSettings } from "@/lib/types";
import { PERSON_COLORS, isLightTint, pickPersonTint } from "@/lib/types";
import { downloadPeopleCsv, parsePeopleCsv } from "@/lib/people-csv";
import { letterTakesNudge, remindersOf } from "@/lib/reminders";
import { invoiceToResend, sendCurrentInvoiceMail } from "@/lib/send-current-mail";
import { readStudioFlags, rememberStudio } from "@/lib/studio-flags";

export const Route = createFileRoute("/app/clients")({
  validateSearch: z.object({
    open: z.string().optional(),
  }),
  component: ClientsPage,
});

type Filter = "all" | "due" | "clear" | "empty";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "due", label: "Owes you" },
  { id: "clear", label: "Paid up" },
  { id: "empty", label: "No invoices" },
];

function ClientsPage() {
  const clients = useLetterdue((s) => s.clients);
  const localInvoices = useLetterdue((s) => s.invoices);
  const settings = useLetterdue((s) => s.settings);
  const hasHydrated = useLetterdue((s) => s.hasHydrated);
  const removeClient = useLetterdue((s) => s.removeClient);
  const addClient = useLetterdue((s) => s.addClient);
  const importClients = useLetterdue((s) => s.importClients);
  const patchClient = useLetterdue((s) => s.patchClient);
  const upsertInvoice = useLetterdue((s) => s.upsertInvoice);
  const navigate = useNavigate();
  const { open: openFromDesk } = Route.useSearch();
  const [sharePeople, setSharePeople] = useState(() => readStudioFlags().sharePeople);
  const [boardRows, setBoardRows] = useState<{ ownerEmail: string; invoice: Invoice }[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const csvRef = useRef<HTMLInputElement>(null);
  const [firmShop, setFirmShop] = useState<ReminderSettings | null>(null);
  const shop = firmShop ?? remindersOf(settings);

  useEffect(() => {
    if (!openFromDesk) return;
    setFilter("all");
    setQ("");
    setOpenId(openFromDesk);
    window.requestAnimationFrame(() => {
      document.querySelector(`[data-person="${openFromDesk}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }, [openFromDesk]);

  useEffect(() => {
    void loadStudioBoard()
      .then((r) => {
        if (!r.studio) return;
        setBoardRows(r.rows.map((row) => ({ ownerEmail: row.ownerEmail, invoice: row.invoice })));
      })
      .catch(() => undefined);
    void loadMyStudio()
      .then((r) => {
        rememberStudio(r.studio);
        setFirmShop(r.studio?.nudgeFrom === "owner" ? (r.studio.nudgeClock ?? null) : null);
        setSharePeople(Boolean(r.studio) && r.studio?.sharePeople !== false);
      })
      .catch(() => {
        rememberStudio(null);
        setFirmShop(null);
        setSharePeople(false);
      });
  }, []);

  const invoices = sharePeople && boardRows ? boardRows.map((row) => row.invoice) : localInvoices;

  const rows = useMemo(
    () =>
      clients.map((c) => {
        const theirs = invoices
          .filter((i) => i.clientName.trim().toLowerCase() === c.name.trim().toLowerCase())
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
        const due = theirs
          .filter((i) => i.kind === "invoice" && i.status !== "paid" && i.status !== "void")
          .reduce((s, i) => s + invoiceTotals(i).balance, 0);
        return { c, theirs, due, latest: theirs[0] };
      }),
    [clients, invoices],
  );

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(({ c, theirs, due }) => {
      if (filter === "due" && due <= 0) return false;
      if (filter === "clear" && (due > 0 || !theirs.length)) return false;
      if (filter === "empty" && theirs.length) return false;
      if (!needle) return true;
      return `${c.name} ${c.email} ${c.address}`.toLowerCase().includes(needle);
    });
  }, [rows, q, filter]);

  useEffect(() => {
    setPage(1);
  }, [q, filter]);

  const pageCount = Math.max(1, Math.ceil(visible.length / 10));
  const safePage = Math.min(page, pageCount);
  const pageRows = pageOf(visible, safePage);

  const visibleIds = visible.map(({ c }) => c.id);
  const allPicked = visibleIds.length > 0 && visibleIds.every((id) => picked.includes(id));
  const somePicked = visibleIds.some((id) => picked.includes(id));
  const toggleAll = () => {
    setPicked((p) => (allPicked ? p.filter((id) => !visibleIds.includes(id)) : [...new Set([...p, ...visibleIds])]));
  };

  const startEdit = (c: Client) => {
    setAdding(false);
    setEditingId(c.id);
    setName(c.name);
    setEmail(c.email);
    setAddress(c.address);
  };

  const resendClient = async (name: string) => {
    if (!settings.isPro) {
      toast.error("Sending from Letterdue is Pro.");
      return;
    }
    const inv = invoiceToResend(invoices, name);
    if (!inv) {
      toast.error("No open invoice with an email for that name.");
      return;
    }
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

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl">{sharePeople ? "The firm’s people" : "Clients"}</h1>
            <p className="mt-1 text-sm text-muted">
              {sharePeople
                ? "One list for every seat. Add a name here and it shows on all desks. Totals include the whole floor."
                : "Open a name to see every invoice. Totals are what’s still due."}
            </p>
          </div>
        </div>
        <div className="mt-4 flex min-h-9 flex-wrap gap-2">
          {hasHydrated && settings.isPro ? (
            <>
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
                const people = parsePeopleCsv(text);
                if (!people.length) {
                  toast.error("No names in that CSV. Need a name column.");
                  return;
                }
                const { added, updated } = importClients(people);
                toast.success(
                  `${added} added${updated ? ` · ${updated} already there, email/address updated` : ""}.`,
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
              if (!clients.length) {
                toast.error("No people to export.");
                return;
              }
              downloadPeopleCsv(clients);
              toast.success("People CSV saved");
            }}
          >
            <Download className="size-4" />
            Export CSV
          </Button>
            </>
          ) : null}
          {hasHydrated ? (
          <Button
            size="sm"
            variant="outline"
            className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
            onClick={() => {
              setAdding((v) => !v);
              setEditingId(null);
            }}
          >
            <Plus className="size-4" />
            Add client
          </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Input
          className="mt-0 h-11 max-w-xs"
          placeholder="Search name, email, address"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                "inline-flex h-11 items-center rounded-md px-4 text-sm font-semibold ring-1",
                filter === item.id
                  ? "bg-clay text-clay-fg ring-clay"
                  : "bg-sheet text-clay ring-clay hover:bg-clay hover:text-clay-fg",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        {picked.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                if (!confirm(`Delete ${picked.length} people?`)) return;
                for (const id of picked) removeClient(id);
                setPicked([]);
                if (openId && picked.includes(openId)) setOpenId(null);
                toast.success("Deleted");
              }}
            >
              Delete selected
            </Button>
            {settings.isPro ? (
              <Button
                size="sm"
                variant="outline"
                className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
                onClick={() => {
                  const chosen = clients.filter((c) => picked.includes(c.id));
                  if (!chosen.length) {
                    toast.error("No people to export.");
                    return;
                  }
                  downloadPeopleCsv(chosen);
                  toast.success("People CSV saved");
                }}
              >
                Download selected
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {adding ? (
        <ClientForm
          title="New client"
          name={name}
          email={email}
          address={address}
          onName={setName}
          onEmail={setEmail}
          onAddress={setAddress}
          submitLabel="Save client"
          onSubmit={() => {
            const row = addClient({ name, email, address });
            if (!row) {
              toast.error("Need a name and a real email.");
              return;
            }
            toast.success(`Added ${row.name}`);
            setName("");
            setEmail("");
            setAddress("");
            setAdding(false);
            setOpenId(row.id);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : null}

      {visible.length ? (
        <div className="mt-4 flex items-center gap-3 px-1 py-2 text-sm text-muted">
          <input
            type="checkbox"
            className="size-4"
            checked={allPicked}
            ref={(el) => {
              if (el) el.indeterminate = somePicked && !allPicked;
            }}
            onChange={toggleAll}
            aria-label="Select all people"
          />
          <button type="button" className="font-medium text-ink hover:underline" onClick={toggleAll}>
            {allPicked ? "Unselect all" : "Select all"}
          </button>
          <span>
            {visible.length} {visible.length === 1 ? "person" : "people"}
            {picked.length ? ` · ${picked.length} selected` : ""}
          </span>
        </div>
      ) : null}

      <ul className={visible.length ? "mt-1 space-y-3" : "mt-6 space-y-3"}>
        {pageRows.map(({ c, theirs, due, latest }) => {
          const nudge = due > 0 ? invoiceToResend(invoices, c.name) : null;
          const canNudge = Boolean(nudge && settings.isPro && nudge.clientEmail.includes("@"));
          const tint =
            c.tint && PERSON_COLORS.some((color) => color.toLowerCase() === c.tint!.toLowerCase())
              ? c.tint
              : pickPersonTint(visible.map(({ c: row }) => row.tint || ""));
          return (
          <li
            key={c.id}
            data-person={c.id}
            className={cn("people-card group rounded-xl ring-1 ring-clay", isLightTint(tint) && "is-light")}
            style={{ ["--person-tint" as string]: tint }}
          >
            <div className="action-row px-4 py-4">
              <div className="action-row-main flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0"
                  checked={picked.includes(c.id)}
                  onChange={(e) =>
                    setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((id) => id !== c.id)))
                  }
                />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="truncate text-xs text-muted">
                    {theirs.length} invoice{theirs.length === 1 ? "" : "s"} · {money(due, settings.currency)} due
                    {c.email ? ` · ${c.email}` : ""}
                  </p>
                </button>
              </div>
              <div className="action-row-btns">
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
                  hideMobileTip
                  pressed={openId === c.id}
                  onClick={() => setOpenId(openId === c.id ? null : c.id)}
                />
                <LetterMarkButton
                  mark={MarkEdit}
                  label="Edit"
                  hideMobileTip
                  pressed={editingId === c.id}
                  onClick={() => {
                    if (editingId === c.id) {
                      setEditingId(null);
                      return;
                    }
                    startEdit(c);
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
                <LetterMarkButton
                  mark={MarkNew}
                  label="New invoice"
                  onClick={() => {
                    void startNewInvoice({ clientName: c.name, clientEmail: c.email, clientAddress: c.address }).then((inv) => {
                      void navigate({ to: "/app/invoice/$id", params: { id: inv.id } });
                    });
                  }}
                />
                {settings.isPro ? (
                  <NudgeChips
                    value={c.remind ?? "shop"}
                    shop={shop}
                    frozen={Boolean(firmShop)}
                    onPick={(mode) => {
                      patchClient(c.id, { remind: mode });
                      const key = c.name.trim().toLowerCase();
                      if (boardRows) {
                        for (const row of boardRows) {
                          if (row.invoice.clientName.trim().toLowerCase() !== key) continue;
                          if (!letterTakesNudge(row.invoice)) continue;
                          void patchStudioInvoice({
                            data: { ownerEmail: row.ownerEmail, invoiceId: row.invoice.id, remind: mode },
                          });
                        }
                      }
                      toast.success(
                        mode === "off"
                          ? `Won’t nudge ${c.name}’s open letters`
                          : mode === "on"
                            ? `Will nudge ${c.name}’s open letters`
                            : `${c.name} follows the shop clock`,
                      );
                    }}
                  />
                ) : (
                  <NudgeChips
                    value="shop"
                    shop={shop}
                    locked
                    onPick={() => undefined}
                    onLock={() => {
                      toast.error("Nudges are Pro.");
                      void navigate({ to: "/pricing" });
                    }}
                  />
                )}
              </div>
            </div>
            {editingId === c.id ? (
              <div className="border-t border-clay/20 px-4 pb-4">
                <ClientForm
                  title="Edit client"
                  name={name}
                  email={email}
                  address={address}
                  onName={setName}
                  onEmail={setEmail}
                  onAddress={setAddress}
                  submitLabel="Save changes"
                  onSubmit={() => {
                    if (!name.trim()) {
                      toast.error("Need a name.");
                      return;
                    }
                    patchClient(c.id, { name, email, address });
                    toast.success("Client updated");
                    setEditingId(null);
                  }}
                  onCancel={() => setEditingId(null)}
                />
              </div>
            ) : null}
            {openId === c.id ? (
              <ClientInvoices
                  client={c}
                  invoices={theirs}
                  busy={busyId === c.id}
                  onDownload={async () => {
                    if (!theirs.length) {
                      toast.error("No invoices for this client.");
                      return;
                    }
                    setBusyId(c.id);
                    try {
                      for (const inv of theirs) {
                        const blob = await pdfFromInvoice(inv, settings);
                        triggerBlobDownload(blob, invoicePdfName(inv));
                      }
                      toast.success(`Saved ${theirs.length} PDF${theirs.length === 1 ? "" : "s"}`);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Couldn’t download.");
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  onDelete={() => {
                    if (!confirm(`Delete ${c.name}? Invoices stay on the desk.`)) return;
                    removeClient(c.id);
                    toast.success("Client removed");
                  }}
                />
            ) : null}
          </li>
          );
        })}
      </ul>
      <ListPager page={safePage} total={visible.length} onPage={setPage} />
      {!rows.length ? (
        <p className="mt-8 text-sm text-muted">No clients yet. Add one, or they’ll appear when you bill someone.</p>
      ) : !visible.length ? (
        <p className="mt-8 text-sm text-muted">Nothing matches that search.</p>
      ) : null}
    </div>
  );
}

function ClientForm({
  title,
  name,
  email,
  address,
  onName,
  onEmail,
  onAddress,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  title: string;
  name: string;
  email: string;
  address: string;
  onName: (v: string) => void;
  onEmail: (v: string) => void;
  onAddress: (v: string) => void;
  submitLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      className="mt-6 space-y-3 rounded-xl bg-sheet p-5 text-ink ring-1 ring-clay"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <p className="font-medium text-clay">{title}</p>
      <label className="block">
        <Label>Name</Label>
        <Input value={name} onChange={(e) => onName(e.target.value)} required />
      </label>
      <label className="block">
        <Label>Email</Label>
        <Input type="email" value={email} onChange={(e) => onEmail(e.target.value)} />
      </label>
      <label className="block">
        <Label>Address</Label>
        <Textarea className="min-h-20" value={address} onChange={(e) => onAddress(e.target.value)} />
      </label>
      <div className="flex gap-2">
        <Button type="submit">{submitLabel}</Button>
        <Button type="button" variant="chip" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ClientInvoices({
  client,
  invoices,
  busy,
  onDownload,
  onDelete,
}: {
  client: Client;
  invoices: Invoice[];
  busy: boolean;
  onDownload: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="border-t border-clay/25 px-4 py-3">
      {client.address ? <p className="mb-3 whitespace-pre-line text-xs text-muted">{client.address}</p> : null}
      {invoices.length ? (
        <ul className="space-y-2">
          {invoices.map((inv) => {
            return (
              <li key={inv.id}>
                <Link
                  to="/app/invoice/$id"
                  params={{ id: inv.id }}
                  className="flex items-center justify-between gap-3 rounded-md bg-sheet px-3 py-2 text-sm font-semibold text-clay ring-1 ring-clay hover:bg-sheet hover:text-clay"
                >
                  <span>
                    {inv.number} · {inv.status}
                    <span className="block text-xs font-medium text-clay/70">due {inv.dueOn}</span>
                  </span>
                  <span className="tabular-nums">{money(rowAmount(inv), inv.currency)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">No invoices yet.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="chip" disabled={busy} onClick={onDownload}>
          <Download className="size-4" />
          {busy ? "Saving…" : "Download all PDFs"}
        </Button>
        <Button size="sm" variant="warn" onClick={onDelete}>
          <Trash2 className="size-4" />
          Delete client
        </Button>
      </div>
    </div>
  );
}
