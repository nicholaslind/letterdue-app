import { useEffect, useRef, useState } from "react";
import { authClient, getBearerToken } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { loadMyPayments, pullMyDesk, pushMyDesk, runMyNudges } from "@/lib/billing";
import { pdfFromInvoice } from "@/lib/invoice-pdf";
import { peopleWithEmail } from "@/lib/people-from-letter";
import { isTourLetter, withDemoPeople, withDemoServices } from "@/lib/samples";
import { switchDeskStorage, useLetterdue } from "@/lib/store";
import type { Client, Invoice, Settings } from "@/lib/types";

export function DeskSync() {
  const { user, isPending } = useCurrentUserState();
  const isPro = useLetterdue((s) => s.settings.isPro);
  const hasHydrated = useLetterdue((s) => s.hasHydrated);
  const scoped = useRef<string | "guest" | null>(null);
  const pulled = useRef(false);
  const [bucket, setBucket] = useState<string | "guest" | null>(null);

  useEffect(() => {
    if (isPending) return;
    const waiting =
      !user &&
      (() => {
        try {
          return Boolean(sessionStorage.getItem("letterdue-signed-in") || getBearerToken());
        } catch {
          return false;
        }
      })();
    if (waiting) {
      void authClient.getSession({ fetchOptions: { cache: "no-store" } }).catch(() => undefined);
      const t = window.setTimeout(() => {
        try {
          sessionStorage.removeItem("letterdue-signed-in");
        } catch {
          /* ignore */
        }
        if (scoped.current) return;
        scoped.current = "guest";
        pulled.current = false;
        void switchDeskStorage(null).then(() => setBucket("guest"));
      }, 8000);
      return () => window.clearTimeout(t);
    }
    const key = user && !user.isDevFallback ? user.id : "guest";
    if (user?.id) {
      try {
        sessionStorage.removeItem("letterdue-signed-in");
      } catch {
        /* ignore */
      }
    }
    if (scoped.current === key) return;
    let wait: number | undefined;
    let stop = false;
    const apply = () => {
      scoped.current = key;
      pulled.current = false;
      void switchDeskStorage(key === "guest" ? null : key).then(() => {
        if (!stop) setBucket(key);
      });
    };
    if (key === "guest") wait = window.setTimeout(apply, 2000);
    else apply();
    return () => {
      stop = true;
      if (wait) window.clearTimeout(wait);
    };
  }, [user, isPending]);

  useEffect(() => {
    const key = user && !user.isDevFallback ? user.id : "guest";
    if (isPending || !hasHydrated || bucket !== key) return;
    if (!user || user.isDevFallback || !isPro) {
      pulled.current = false;
      return;
    }
    if (pulled.current) return;
    pulled.current = true;
    void pullMyDesk()
      .then((result) => {
        const desk = result.json
          ? (JSON.parse(result.json) as { settings?: Settings; invoices?: Invoice[]; clients?: Client[] })
          : null;
        const local = useLetterdue.getState();
        if (desk) {
          const dropped = new Set(local.droppedInvoiceIds);
          const byId = new Map<string, Invoice>();
          for (const inv of desk.invoices ?? []) if (!dropped.has(inv.id)) byId.set(inv.id, inv);
          for (const inv of local.invoices) {
            if (dropped.has(inv.id)) continue;
            const other = byId.get(inv.id);
            if (!other || inv.updatedAt > other.updatedAt) byId.set(inv.id, inv);
          }
          const clientById = new Map<string, Client>();
          for (const c of desk.clients ?? []) clientById.set(c.id, c);
          for (const c of local.clients) if (!clientById.has(c.id)) clientById.set(c.id, c);
          const remoteHeads = desk.settings?.letterheads ?? [];
          const localHeads = local.settings.letterheads ?? [];
          const heads = new Map(remoteHeads.map((lh) => [lh.id, lh]));
          for (const lh of localHeads) {
            const other = heads.get(lh.id);
            if (!other) heads.set(lh.id, lh);
            else heads.set(lh.id, { ...other, ...lh, name: (lh.name || "").trim() || other.name });
          }
          const mergedSettings = {
            ...local.settings,
            ...desk.settings,
            isPro: true as const,
            letterheads: [...heads.values()],
            activeLetterheadId:
              local.settings.activeLetterheadId || desk.settings?.activeLetterheadId || [...heads.values()][0]?.id || "",
          };
          useLetterdue.setState({
            settings: { ...mergedSettings, services: withDemoServices(mergedSettings.services) },
            invoices: [...byId.values()],
            clients: withDemoPeople(peopleWithEmail([...clientById.values()])),
          });
          useLetterdue.getState().spawnRetainers();
        } else if (local.invoices.length) {
          void pushMyDesk({
            data: { json: JSON.stringify({ settings: local.settings, invoices: local.invoices, clients: local.clients }) },
          });
        }
      })
      .catch(() => {
        pulled.current = false;
      });
  }, [user, isPending, isPro, hasHydrated, bucket]);

  useEffect(() => {
    if (!user || user.isDevFallback || !isPro || !hasHydrated) return;
    const applyPays = () => {
      void loadMyPayments()
        .then((r) => {
          for (const pay of r.payments) {
            useLetterdue.getState().applyStripePayment(pay.invoiceId, pay.sessionId, pay.amount);
          }
        })
        .catch(() => undefined);
    };
    applyPays();
    const tick = window.setInterval(applyPays, 12_000);
    const absorbDesk = () => {
      void pullMyDesk()
        .then((result) => {
          if (!result.json) return;
          const desk = JSON.parse(result.json) as { invoices?: Invoice[] };
          const remote = desk.invoices ?? [];
          const local = useLetterdue.getState();
          const dropped = new Set(local.droppedInvoiceIds);
          const byId = new Map(remote.map((row) => [row.id, row]));
          const next: Invoice[] = [];
          const seen = new Set<string>();
          let dirty = false;
          const fresh = (inv: Invoice) => {
            const t = Date.parse(inv.createdAt);
            return Number.isFinite(t) && Date.now() - t < 120_000 && inv.status === "draft";
          };
          for (const inv of local.invoices) {
            if (dropped.has(inv.id)) continue;
            if (isTourLetter(inv)) {
              next.push(inv);
              seen.add(inv.id);
              continue;
            }
            const other = byId.get(inv.id);
            if (other) {
              seen.add(inv.id);
              if (other.updatedAt > inv.updatedAt) {
                dirty = true;
                next.push({ ...other, remind: other.remind ?? inv.remind });
              } else {
                next.push(inv.remind === other.remind ? inv : { ...inv, remind: other.remind ?? inv.remind });
                if (inv.remind !== other.remind && other.remind) dirty = true;
              }
              continue;
            }
            if (fresh(inv)) {
              next.push(inv);
              continue;
            }
            dirty = true;
          }
          for (const inv of remote) {
            if (dropped.has(inv.id) || seen.has(inv.id) || isTourLetter(inv)) continue;
            next.push(inv);
            dirty = true;
          }
          if (dirty) useLetterdue.setState({ invoices: next });
        })
        .catch(() => undefined);
    };
    const absorb = window.setInterval(absorbDesk, 8000);
    const nudgeTick = () => {
      void runMyNudges({ data: { origin: window.location.origin, ignoreHour: false } }).catch(() => undefined);
    };
    const nudgeWait = window.setTimeout(nudgeTick, 20_000);
    const nudgeClock = window.setInterval(nudgeTick, 15 * 60 * 1000);
    const onShow = () => {
      if (document.visibilityState === "visible") applyPays();
    };
    const onPrint = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const state = useLetterdue.getState();
      const inv = state.invoices.find((i) => i.id === id);
      if (!inv || !state.settings.isPro) return;
      void pdfFromInvoice(inv, state.settings).catch(() => undefined);
    };
    window.addEventListener("letterdue-print", onPrint);
    let t: number | undefined;
    let lastSnap = "";
    const unsub = useLetterdue.subscribe((state) => {
      const snap = JSON.stringify({
        settings: state.settings,
        invoices: state.invoices,
        clients: state.clients,
      });
      if (snap === lastSnap) return;
      lastSnap = snap;
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        void pushMyDesk({ data: { json: snap } }).catch(() => undefined);
      }, 800);
    });
    return () => {
      unsub();
      window.clearTimeout(t);
      window.clearInterval(tick);
      window.clearInterval(absorb);
      window.clearTimeout(nudgeWait);
      window.clearInterval(nudgeClock);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("letterdue-print", onPrint);
    };
  }, [user, isPro, hasHydrated]);

  return null;
}
