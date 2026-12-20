import { create } from "zustand";
import { persist } from "zustand/middleware";
import { billToForSlot, demoPeople, demoServices, isStaleDemoCopy, isStaleDemoName, withDemoPeople, withDemoServices } from "./samples";
import { applyStripePayment } from "./invoice-pay";
import { invoiceTotals } from "./money";
import { applyLetterhead, LETTERHEAD_COLORS, MAX_LETTERHEADS, MAX_SIGNATURES, pickPersonTint } from "./types";
import type { Client, Invoice, Letterhead, ReminderSettings, SavedService, SavedSignature, Settings, TemplateId } from "./types";
import { letterTakesNudge, remindersOf } from "./reminders";
import { peopleWithEmail, personEmailKey, rememberClientOnList } from "./people-from-letter";
import { retainerJobs, retainerSeed } from "./retainers";
import { invoiceNumberTaken, nextFreeInvoiceNumber, usedInvoiceNumbers } from "./invoice-numbers";
import { addDaysISO, formatInvoiceNumber, invoiceSeq, nextInvoiceSeq, todayISO, uid } from "./utils";

function queueInvoicePrint(id: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("letterdue-print", { detail: id }));
}

function defaultLetterhead(): Letterhead {
  return {
    id: "lh-1",
    slot: 1,
    name: "Atelier Rowan",
    color: LETTERHEAD_COLORS[0],
    layout: "atelier",
    businessName: "Atelier Rowan",
    ownerName: "Mara Ellison",
    email: "mara@atelierrowan.example",
    phone: "(843) 555-0144",
    address: "18 King Street\nCharleston, SC 29401",
    netDays: 0,
  };
}

export function defaultSettings(): Settings {
  const lh = defaultLetterhead();
  return {
    businessName: lh.businessName,
    ownerName: lh.ownerName,
    email: lh.email,
    phone: lh.phone,
    address: lh.address,
    currency: "USD",
    netDays: 0,
    nextNumber: 1044,
    setAsidePct: 0,
    isPro: false,
    letterheads: [lh],
    activeLetterheadId: lh.id,
    services: demoServices(),
    signatures: [],
    reminders: { enabled: false, days: 7, hour: 9, timezone: "America/Chicago" },
  };
}

function sampleInvoice(partial: Partial<Invoice> & Pick<Invoice, "id" | "number" | "template" | "status">): Invoice {
  const issued = "2026-09-05";
  const client = billToForSlot(1);
  const stamp = "2026-09-05T12:00:00.000Z";
  return {
    kind: "invoice",
    issuedOn: issued,
    dueOn: addDaysISO(issued, 14),
    clientName: client.name,
    clientEmail: client.email,
    clientAddress: client.address,
    notes: client.notes,
    salesTaxPct: 0,
    discount: 0,
    currency: "USD",
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
    lineItems:
      partial.lineItems?.map((line, i) => ({ ...line, id: line.id || `${partial.id}-l${i}` })) ??
      client.lines.map((line, i) => ({ id: `${partial.id}-l${i}`, ...line })),
  };
}

function demoInvoices(): Invoice[] {
  const northfield = billToForSlot(1);
  const hale = billToForSlot(2);
  const whitmore = billToForSlot(3);
  const calder = billToForSlot(4);
  return [
    sampleInvoice({
      id: "inv-demo-1",
      number: "INV-1043",
      template: "atelier",
      status: "sent",
      clientName: northfield.name,
      clientEmail: northfield.email,
      clientAddress: northfield.address,
      lineItems: northfield.lines.map((line, i) => ({ id: `inv-demo-1-l${i}`, ...line })),
      notes: northfield.notes,
      updatedAt: "2026-09-05T12:00:04.000Z",
    }),
    sampleInvoice({
      id: "inv-demo-2",
      number: "INV-1042",
      template: "ledger",
      status: "draft",
      clientName: hale.name,
      clientEmail: hale.email,
      clientAddress: hale.address,
      lineItems: hale.lines.map((line, i) => ({ id: `inv-demo-2-l${i}`, ...line })),
      notes: hale.notes,
      updatedAt: "2026-09-05T12:00:03.000Z",
    }),
    sampleInvoice({
      id: "inv-demo-3",
      number: "INV-1041",
      template: "bond",
      status: "paid",
      amountPaid: 4200,
      paidOn: "2026-09-05",
      clientName: whitmore.name,
      clientEmail: whitmore.email,
      clientAddress: whitmore.address,
      lineItems: whitmore.lines.map((line, i) => ({ id: `inv-demo-3-l${i}`, ...line })),
      notes: whitmore.notes,
      updatedAt: "2026-09-05T12:00:02.000Z",
    }),
    sampleInvoice({
      id: "inv-demo-4",
      number: "INV-1040",
      template: "atelier",
      status: "void",
      clientName: calder.name,
      clientEmail: calder.email,
      clientAddress: calder.address,
      lineItems: calder.lines.map((line, i) => ({ id: `inv-demo-4-l${i}`, ...line })),
      notes: calder.notes,
      updatedAt: "2026-09-05T12:00:01.000Z",
    }),
  ];
}

function demoClients(): Client[] {
  return demoPeople();
}

function withDemoInvoices(invoices: Invoice[] | undefined): Invoice[] {
  if (!invoices) return demoInvoices();
  return invoices.filter((inv) => {
    if (isStaleDemoName(inv.clientName || "")) return false;
    return !isStaleDemoCopy(`${inv.jobName || ""} ${inv.jobSite || ""} ${inv.scope || ""} ${inv.exclusions || ""} ${inv.notes || ""}`);
  });
}

function normalizeSettings(s: Settings): Settings {
  const demoNet = s.netDays === 14 && s.setAsidePct === 30;
  const demoStudio = /harbor\s*&\s*ink/i.test(s.businessName || "") || /^mara bell$/i.test((s.ownerName || "").trim());
  const letterheads = (s.letterheads?.length ? s.letterheads : [defaultLetterhead()]).map((lh, i) => {
    const slot = Number.isInteger(lh.slot) && lh.slot >= 1 && lh.slot <= MAX_LETTERHEADS ? lh.slot : i + 1;
    const raw = (lh.name || "").trim();
    const name =
      raw && !/^[0-9a-f-]{20,}$/i.test(raw) ? raw : (lh.businessName || `Letterhead ${slot}`).trim();
    const row = {
      ...lh,
      slot,
      name,
      netDays: lh.netDays ?? (demoNet ? 0 : (s.netDays ?? 0)),
      color: LETTERHEAD_COLORS[(slot - 1) % LETTERHEAD_COLORS.length],
    };
    if (demoStudio && i === 0) {
      const fresh = defaultLetterhead();
      return { ...row, ...fresh, id: row.id, slot: row.slot, color: row.color };
    }
    return row;
  });
  return {
    ...defaultSettings(),
    ...s,
    ...(demoStudio
      ? {
          businessName: letterheads[0].businessName,
          ownerName: letterheads[0].ownerName,
          email: letterheads[0].email,
          phone: letterheads[0].phone,
          address: letterheads[0].address,
        }
      : {}),
    letterheads,
    activeLetterheadId: s.activeLetterheadId || letterheads[0].id,
    services: withDemoServices(s.services),
    signatures: s.signatures ?? [],
    netDays: demoNet ? 0 : (s.netDays ?? 0),
    setAsidePct: demoNet ? 0 : (s.setAsidePct ?? 0),
  };
}

type LetterdueState = {
  settings: Settings;
  invoices: Invoice[];
  clients: Client[];
  droppedInvoiceIds: string[];
  droppedClientEmails: string[];
  hasHydrated: boolean;
  patchSettings: (patch: Partial<Settings>) => void;
  newInvoice: (seed?: Partial<Invoice>) => Invoice;
  upsertInvoice: (invoice: Invoice) => void;
  removeInvoice: (id: string) => void;
  removeInvoices: (ids: string[]) => void;
  duplicateInvoice: (id: string) => Invoice | null;
  recordPayment: (id: string, amount: number) => void;
  voidInvoice: (id: string) => void;
  applyStripePayment: (id: string, sessionId: string, amount: number) => void;
  convertToInvoice: (id: string) => Invoice | null;
  billNextMonth: (id: string) => Invoice | null;
  splitDeposit: (id: string, pct: number) => Invoice | null;
  removeClient: (id: string) => void;
  addClient: (client: { name: string; email?: string; address?: string }) => Client | null;
  rememberSentClient: (letter: { clientName?: string; clientEmail?: string; clientAddress?: string }) => Client | null;
  importClients: (rows: { name: string; email?: string; address?: string }[]) => { added: number; updated: number };
  spawnRetainers: () => number;
  patchClient: (id: string, patch: Partial<Pick<Client, "name" | "email" | "address" | "remind">>) => void;
  upsertClient: (client: Client) => void;
  addLetterhead: () => void;
  saveLetterhead: (lh: Letterhead) => void;
  selectLetterhead: (id: string) => void;
  removeLetterhead: (id: string) => void;
  addService: (description: string, rate: number) => void;
  removeService: (id: string) => void;
  addSignature: (name: string, dataUrl: string) => void;
  saveSignature: (sig: SavedSignature) => void;
  selectSignature: (id: string) => void;
  removeSignature: (id: string) => void;
  loadDemo: () => void;
  startFresh: () => void;
  leaveAccount: () => void;
  studioNudgeFrozen: boolean;
  studioNudge: ReminderSettings | null;
  setStudioNudge: (frozen: boolean, prefs: ReminderSettings | null) => void;
};

export const useLetterdue = create<LetterdueState>()(
  persist(
    (set, get) => ({
      settings: defaultSettings(),
      invoices: demoInvoices(),
      clients: demoClients(),
      droppedInvoiceIds: [],
      droppedClientEmails: [],
      hasHydrated: false,
      studioNudgeFrozen: false,
      studioNudge: null,
      setStudioNudge: (frozen, prefs) => set({ studioNudgeFrozen: frozen, studioNudge: prefs }),
      patchSettings: (patch) => {
        const cur = get().settings;
        set({
          settings: {
            ...cur,
            ...patch,
            reminders: patch.reminders ? { ...remindersOf(cur), ...patch.reminders } : cur.reminders,
          },
        });
      },
      newInvoice: (seed) => {
        const settings = get().settings;
        const issued = todayISO();
        const kind = seed?.kind ?? "invoice";
        const used = usedInvoiceNumbers(get().invoices);
        const seq = seed?.number
          ? invoiceSeq(seed.number)
          : nextInvoiceSeq(used, settings.nextNumber);
        let number = seed?.number || formatInvoiceNumber(kind, seq);
        if (invoiceNumberTaken(number, used)) {
          number = nextFreeInvoiceNumber(kind, used, settings.nextNumber);
        }
        const invoice: Invoice = {
          id: uid(),
          number,
          kind,
          status: "draft",
          template: settings.isPro
            ? (settings.letterheads?.find((l) => l.id === settings.activeLetterheadId)?.layout ?? "atelier")
            : "atelier",
          letterheadId: settings.activeLetterheadId,
          issuedOn: issued,
          dueOn: addDaysISO(
            issued,
            kind === "bid"
              ? 30
              : (settings.letterheads?.find((l) => l.id === settings.activeLetterheadId)?.netDays ?? settings.netDays),
          ),
          clientName: "",
          clientEmail: "",
          clientAddress: "",
          lineItems: [{ id: uid(), description: "", qty: 1, rate: 0 }],
          notes: "",
          salesTaxPct: 0,
          discount: 0,
          currency: settings.currency,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (seed) Object.assign(invoice, seed, { id: invoice.id, number: seed.number || invoice.number, kind: seed.kind || invoice.kind });
        set({
          invoices: [invoice, ...get().invoices],
          settings: { ...settings, nextNumber: Math.max(settings.nextNumber, seq + 1) },
        });
        return invoice;
      },
      upsertInvoice: (invoice) => {
        if (get().droppedInvoiceIds.includes(invoice.id)) return;
        const invoices = get().invoices;
        const used = usedInvoiceNumbers(invoices, [], invoice.id);
        let row = { ...invoice, updatedAt: new Date().toISOString() };
        if (invoiceNumberTaken(row.number, used)) {
          row = { ...row, number: nextFreeInvoiceNumber(row.kind, used, get().settings.nextNumber) };
        }
        const idx = invoices.findIndex((i) => i.id === invoice.id);
        const next = [...invoices];
        if (idx >= 0) next[idx] = row;
        else next.unshift(row);
        set({ invoices: next });
      },
      removeInvoice: (id) =>
        set({
          invoices: get().invoices.filter((i) => i.id !== id),
          droppedInvoiceIds: get().droppedInvoiceIds.includes(id) ? get().droppedInvoiceIds : [...get().droppedInvoiceIds, id],
        }),
      removeInvoices: (ids) => {
        const drop = new Set(ids);
        set({
          invoices: get().invoices.filter((i) => !drop.has(i.id)),
          droppedInvoiceIds: [...new Set([...get().droppedInvoiceIds, ...ids])],
        });
      },
      duplicateInvoice: (id) => {
        const src = get().invoices.find((i) => i.id === id);
        if (!src) return null;
        const { id: _id, number: _number, amountPaid: _paid, paidOn: _on, stripePaySessions: _pay, shareToken: _share, lastSentAt: _sent, ...rest } = src;
        return get().newInvoice({
          ...rest,
          status: "draft",
          amountPaid: 0,
          paidOn: undefined,
        });
      },
      recordPayment: (id, amount) => {
        const src = get().invoices.find((i) => i.id === id);
        if (!src) return;
        const paid = (src.amountPaid || 0) + amount;
        const { grand } = invoiceTotals(src);
        const done = paid >= grand - 0.009;
        get().upsertInvoice({
          ...src,
          amountPaid: paid,
          status: done ? "paid" : src.status === "draft" ? "sent" : src.status,
          paidOn: done ? todayISO() : src.paidOn,
        });
        if (done) get().rememberSentClient(src);
        queueInvoicePrint(id);
      },
      voidInvoice: (id) => {
        const src = get().invoices.find((i) => i.id === id);
        if (!src) return;
        get().upsertInvoice({ ...src, status: "void" });
      },
      applyStripePayment: (id, sessionId, amount) => {
        const src = get().invoices.find((i) => i.id === id);
        if (!src) return;
        const next = applyStripePayment(src, sessionId, amount);
        get().upsertInvoice(next);
        if (next.status === "paid") get().rememberSentClient(src);
        queueInvoicePrint(id);
      },
      convertToInvoice: (id) => {
        const src = get().invoices.find((i) => i.id === id);
        if (!src || src.kind === "invoice" || src.status === "void") return null;
        if (src.convertedToId) {
          return get().invoices.find((i) => i.id === src.convertedToId) ?? null;
        }
        const settings = get().settings;
        const net = settings.letterheads.find((l) => l.id === settings.activeLetterheadId)?.netDays ?? settings.netDays;
        const layout = settings.isPro
          ? (settings.letterheads.find((l) => l.id === settings.activeLetterheadId)?.layout ?? src.template)
          : "atelier";
        const made = get().newInvoice({
          kind: "invoice",
          status: "draft",
          template: src.kind === "bid" ? layout : src.template,
          letterheadId: src.letterheadId,
          clientName: src.clientName,
          clientEmail: src.clientEmail,
          clientAddress: src.clientAddress,
          lineItems: src.lineItems.map((line) => ({ ...line, id: uid() })),
          notes: src.notes || (src.jobName ? `Job: ${src.jobName}` : ""),
          salesTaxPct: src.salesTaxPct,
          discount: src.discount,
          currency: src.currency,
          dueOn: addDaysISO(todayISO(), net),
          jobName: src.jobName,
          jobSite: src.jobSite,
          scope: src.scope,
          exclusions: src.exclusions,
          convertedFromId: src.id,
        });
        get().upsertInvoice({
          ...src,
          status: "accepted",
          acceptedAt: todayISO(),
          convertedToId: made.id,
        });
        return made;
      },
      billNextMonth: (id) => {
        const src = get().invoices.find((i) => i.id === id);
        if (!src) return null;
        const issued = addDaysISO(src.issuedOn, 30);
        const { id: _id, number: _number, amountPaid: _paid, paidOn: _on, stripePaySessions: _pay, shareToken: _share, lastSentAt: _sent, ...rest } = src;
        return get().newInvoice({
          ...rest,
          issuedOn: issued,
          dueOn: addDaysISO(issued, get().settings.letterheads.find((l) => l.id === get().settings.activeLetterheadId)?.netDays ?? get().settings.netDays),
          status: "draft",
          amountPaid: 0,
          paidOn: undefined,
        });
      },
      splitDeposit: (id, pct) => {
        const src = get().invoices.find((i) => i.id === id);
        if (!src) return null;
        const { grand } = invoiceTotals(src);
        const deposit = Math.round(grand * pct) / 100;
        const remainder = Math.max(0, grand - deposit);
        get().upsertInvoice({
          ...src,
          lineItems: [{ id: uid(), description: `Deposit (${pct}%) — ${src.number}`, qty: 1, rate: deposit }],
        });
        return get().newInvoice({
          clientName: src.clientName,
          clientEmail: src.clientEmail,
          clientAddress: src.clientAddress,
          template: src.template,
          notes: `Remainder of ${src.number}`,
          remainderOf: src.id,
          lineItems: [{ id: uid(), description: `Remainder — ${src.number}`, qty: 1, rate: remainder }],
        });
      },
      removeClient: (id) => {
        const prev = get().clients.find((c) => c.id === id);
        const mail = personEmailKey(prev?.email || "");
        set({
          clients: get().clients.filter((c) => c.id !== id),
          droppedClientEmails: mail
            ? [...new Set([...get().droppedClientEmails, mail])]
            : get().droppedClientEmails,
        });
      },
      addClient: ({ name, email, address }) => {
        const mail = personEmailKey(email || "");
        const trimmed = (name || "").trim();
        if (!mail) return null;
        const hit = get().clients.find((c) => personEmailKey(c.email || "") === mail);
        if (hit) {
          const row: Client = {
            ...hit,
            name: hit.name.trim() || trimmed || hit.name,
            email: hit.email.trim() || (email || "").trim(),
            address: hit.address.trim() || (address || "").trim(),
          };
          set({
            clients: get().clients.map((c) => (c.id === hit.id ? row : c)),
            droppedClientEmails: get().droppedClientEmails.filter((e) => e !== mail),
          });
          return row;
        }
        const row: Client = {
          id: uid(),
          name: trimmed || mail.split("@")[0] || "Client",
          email: (email || "").trim(),
          address: address ?? "",
          tint: pickPersonTint(get().clients.map((c) => c.tint || "")),
        };
        set({
          clients: [row, ...peopleWithEmail(get().clients)],
          droppedClientEmails: get().droppedClientEmails.filter((e) => e !== mail),
        });
        return row;
      },
      rememberSentClient: (letter) => {
        const mail = personEmailKey(letter.clientEmail || "");
        if (!mail) return null;
        const next = rememberClientOnList(get().clients, letter);
        set({
          clients: next,
          droppedClientEmails: get().droppedClientEmails.filter((e) => e !== mail),
        });
        return next.find((c) => personEmailKey(c.email || "") === mail) ?? null;
      },
      importClients: (rows) => {
        let added = 0;
        let updated = 0;
        for (const row of rows) {
          const before = get().clients.length;
          const saved = get().addClient(row);
          if (!saved) continue;
          if (get().clients.length > before) added += 1;
          else updated += 1;
        }
        return { added, updated };
      },
      spawnRetainers: () => {
        const jobs = retainerJobs(get().invoices);
        for (const job of jobs) get().newInvoice(retainerSeed(job.from, job.issued));
        return jobs.length;
      },
      patchClient: (id, patch) => {
        const prev = get().clients.find((c) => c.id === id);
        if (!prev) return;
        const name = (patch.name ?? prev.name).trim() || prev.name;
        const next: Client = {
          ...prev,
          name,
          email: patch.email ?? prev.email,
          address: patch.address ?? prev.address,
          remind: patch.remind ?? prev.remind,
        };
        const oldKey = prev.name.trim().toLowerCase();
        const stamp = new Date().toISOString();
        set({
          clients: get().clients.map((c) => (c.id === id ? next : c)),
          invoices: get().invoices.map((inv) => {
            if (inv.clientName.trim().toLowerCase() !== oldKey) return inv;
            const stamped =
              patch.remind && letterTakesNudge(inv) ? { ...inv, remind: patch.remind } : inv;
            if (
              stamped.clientName === next.name &&
              stamped.clientEmail === next.email &&
              stamped.clientAddress === next.address &&
              stamped.remind === inv.remind &&
              !patch.remind
            ) {
              return inv;
            }
            return {
              ...stamped,
              clientName: next.name,
              clientEmail: next.email,
              clientAddress: next.address,
              remind: patch.remind && letterTakesNudge(stamped) ? patch.remind : stamped.remind,
              updatedAt: stamp,
            };
          }),
        });
      },
      upsertClient: (client) => {
        const clients = get().clients;
        const idx = clients.findIndex((c) => c.id === client.id);
        const next = [...clients];
        const row = {
          ...client,
          tint: client.tint || pickPersonTint(clients.map((c) => c.tint || "")),
        };
        if (idx >= 0) next[idx] = { ...next[idx], ...row, tint: next[idx].tint || row.tint };
        else next.unshift(row);
        set({ clients: next });
      },
      addLetterhead: () => {
        const settings = get().settings;
        if (settings.letterheads.length >= MAX_LETTERHEADS) return;
        const slot = settings.letterheads.length + 1;
        const source =
          settings.letterheads.find((l) => l.id === settings.activeLetterheadId) ??
          settings.letterheads[0] ??
          defaultLetterhead();
        const lh: Letterhead = {
          ...source,
          id: uid(),
          slot,
          name: `Letterhead ${slot}`,
          color: LETTERHEAD_COLORS[(slot - 1) % LETTERHEAD_COLORS.length],
        };
        set({ settings: { ...settings, letterheads: [...settings.letterheads, lh], activeLetterheadId: lh.id } });
      },
      saveLetterhead: (lh) => {
        const settings = get().settings;
        const named: Letterhead = {
          ...lh,
          name: (lh.name || "").trim() || lh.businessName || `Letterhead ${lh.slot}`,
        };
        set({
          settings: applyLetterhead(
            {
              ...settings,
              letterheads: settings.letterheads.map((row) => (row.id === named.id ? named : row)),
            },
            named,
          ),
        });
      },
      selectLetterhead: (id) => {
        const lh = get().settings.letterheads.find((row) => row.id === id);
        if (!lh) return;
        set({ settings: applyLetterhead(get().settings, lh) });
      },
      removeLetterhead: (id) => {
        const settings = get().settings;
        if (settings.letterheads.length <= 1) return;
        const letterheads = settings.letterheads
          .filter((row) => row.id !== id)
          .map((row, i) => ({ ...row, slot: i + 1 }));
        const nextActive =
          settings.activeLetterheadId === id
            ? letterheads[0]
            : (letterheads.find((row) => row.id === settings.activeLetterheadId) ?? letterheads[0]);
        set({ settings: applyLetterhead({ ...settings, letterheads }, nextActive) });
      },
      addService: (description, rate) => {
        const service: SavedService = { id: uid(), description, rate };
        set({ settings: { ...get().settings, services: [...get().settings.services, service] } });
      },
      removeService: (id) =>
        set({ settings: { ...get().settings, services: get().settings.services.filter((s) => s.id !== id) } }),
      addSignature: (name, dataUrl) => {
        const settings = get().settings;
        if (settings.signatures.length >= MAX_SIGNATURES) return;
        const sig: SavedSignature = { id: uid(), name, dataUrl };
        set({ settings: { ...settings, signatures: [...settings.signatures, sig], activeSignatureId: sig.id } });
      },
      saveSignature: (sig) => {
        const settings = get().settings;
        set({
          settings: {
            ...settings,
            signatures: settings.signatures.map((s) => (s.id === sig.id ? sig : s)),
          },
        });
      },
      selectSignature: (id) => set({ settings: { ...get().settings, activeSignatureId: id } }),
      removeSignature: (id) => {
        const settings = get().settings;
        set({
          settings: {
            ...settings,
            signatures: settings.signatures.filter((s) => s.id !== id),
            activeSignatureId: settings.activeSignatureId === id ? undefined : settings.activeSignatureId,
          },
        });
      },
      loadDemo: () =>
        set({
          settings: defaultSettings(),
          invoices: demoInvoices(),
          clients: demoClients(),
        }),
      startFresh: () =>
        set({
          settings: defaultSettings(),
          invoices: [],
          clients: [],
          droppedInvoiceIds: [],
          droppedClientEmails: [],
        }),
      leaveAccount: () => {
        try {
          for (const key of Object.keys(sessionStorage)) {
            if (key.startsWith("letterdue-desk-pulled:")) sessionStorage.removeItem(key);
          }
        } catch {
          /* ignore */
        }
        set({
          settings: defaultSettings(),
          invoices: [],
          clients: [],
          droppedInvoiceIds: [],
          droppedClientEmails: [],
          studioNudgeFrozen: false,
          studioNudge: null,
        });
      },
    }),
    {
      name: "letterdue-v5-guest",
      skipHydration: true,
      partialize: (s) => ({
        settings: s.settings,
        invoices: s.invoices,
        clients: s.clients,
        droppedInvoiceIds: s.droppedInvoiceIds.slice(-400),
        droppedClientEmails: s.droppedClientEmails.slice(-400),
      }),
      merge: (persisted, current) => {
        const p = persisted as
          | Partial<Pick<LetterdueState, "settings" | "invoices" | "clients" | "droppedInvoiceIds" | "droppedClientEmails">>
          | undefined;
        return {
          ...current,
          settings: normalizeSettings(p?.settings ?? current.settings),
          invoices: withDemoInvoices(p?.invoices ?? current.invoices),
          clients: withDemoPeople(peopleWithEmail(p?.clients ?? current.clients)),
          droppedInvoiceIds: p?.droppedInvoiceIds ?? current.droppedInvoiceIds,
          droppedClientEmails: p?.droppedClientEmails ?? current.droppedClientEmails,
        };
      },
      onRehydrateStorage: () => () => {
        useLetterdue.setState({ hasHydrated: true });
      },
    },
  ),
);

export function hydrateLetterdue() {
  void Promise.resolve(useLetterdue.persist.rehydrate()).finally(() => {
    const state = useLetterdue.getState();
    useLetterdue.setState({
      hasHydrated: true,
      settings: normalizeSettings(state.settings),
      clients: withDemoPeople(peopleWithEmail(state.clients)),
      invoices: withDemoInvoices(state.invoices),
      droppedInvoiceIds: state.droppedInvoiceIds ?? [],
      droppedClientEmails: state.droppedClientEmails ?? [],
    });
  });
}

export async function switchDeskStorage(userId: string | null) {
  const name = userId ? `letterdue-desk:${userId}` : "letterdue-v5-guest";
  let raw: string | null = null;
  try {
    raw = typeof localStorage !== "undefined" ? localStorage.getItem(name) : null;
  } catch {
    raw = null;
  }
  useLetterdue.persist.setOptions({ name });
  if (!raw) {
    useLetterdue.setState({
      hasHydrated: true,
      settings: defaultSettings(),
      invoices: demoInvoices(),
      clients: demoClients(),
      droppedInvoiceIds: [],
      droppedClientEmails: [],
      studioNudgeFrozen: false,
      studioNudge: null,
    });
    return;
  }
  await Promise.resolve(useLetterdue.persist.rehydrate());
  const state = useLetterdue.getState();
  useLetterdue.setState({
    hasHydrated: true,
    settings: normalizeSettings(state.settings),
    clients: withDemoPeople(peopleWithEmail(state.clients)),
    invoices: withDemoInvoices(state.invoices),
    droppedInvoiceIds: state.droppedInvoiceIds ?? [],
    droppedClientEmails: state.droppedClientEmails ?? [],
  });
}
