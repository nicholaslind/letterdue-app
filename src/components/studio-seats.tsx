import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteStudioMember, loadMyStudio, restoreStudioMembers, revokeStudioMember, setStudioPayoutMode } from "@/lib/billing";
import { cn } from "@/lib/utils";
import { rememberStudio } from "@/lib/studio-flags";

type Studio = {
  ownerEmail: string;
  seats: number;
  role: "owner" | "member";
  payoutMode?: "firm" | "each";
  sharePeople?: boolean;
  hideFloor?: boolean;
  members: { email: string; role: string }[];
};

function rosterKey(email: string) {
  return `letterdue-studio-roster:${email.trim().toLowerCase()}`;
}

function readRoster(email: string): string[] {
  try {
    const raw = localStorage.getItem(rosterKey(email));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((row): row is string => typeof row === "string" && row.includes("@")) : [];
  } catch {
    return [];
  }
}

function writeRoster(email: string, members: { email: string }[]) {
  try {
    localStorage.setItem(rosterKey(email), JSON.stringify(members.map((m) => m.email.trim().toLowerCase())));
  } catch {
    /* ignore */
  }
}

function dropRosterEmail(owner: string, email: string) {
  writeRoster(
    owner,
    readRoster(owner)
      .filter((row) => row !== email.trim().toLowerCase())
      .map((row) => ({ email: row })),
  );
}

export function StudioSeats() {
  const [studio, setStudio] = useState<Studio | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () =>
    loadMyStudio()
      .then(async (r) => {
        if (!r.studio) {
          setStudio(null);
          rememberStudio(null);
          return false;
        }
        const cached = readRoster(r.studio.ownerEmail);
        const have = new Set(r.studio.members.map((m) => m.email.trim().toLowerCase()));
        const missing = cached.filter((row) => !have.has(row));
        if (missing.length && r.studio.role === "owner") {
          const restored = await restoreStudioMembers({ data: { emails: missing } }).catch(() => ({ ok: false as const, restored: 0 }));
          if (restored.ok && restored.restored) {
            const again = await loadMyStudio();
            if (again.studio) {
              writeRoster(again.studio.ownerEmail, again.studio.members);
              setStudio(again.studio);
              rememberStudio(again.studio);
              return true;
            }
          }
        }
        writeRoster(r.studio.ownerEmail, r.studio.members);
        setStudio(r.studio);
        rememberStudio(r.studio);
        return true;
      })
      .catch(() => {
        setStudio(null);
        return false;
      });
  useEffect(() => {
    let stop = false;
    const kick = (attempt = 0) => {
      if (stop) return;
      void refresh().then((ok) => {
        if (stop || ok) return;
        if (attempt < 6) window.setTimeout(() => kick(attempt + 1), 400);
      });
    };
    kick();
    const onShow = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      stop = true;
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
  if (!studio || studio.role !== "owner") return null;
  const firm = studio.payoutMode !== "each";
  return (
    <section className="mt-6 rounded-xl bg-paper-raised p-5 ring-1 ring-line">
      <h2 className="font-display text-2xl">Studio seats</h2>
      <p className="mt-1 text-sm text-muted">
        You plus four. Invite a work email; they set their own password. Revoke deletes their login immediately.
      </p>
      <p className="mt-3 text-sm text-muted">
        {studio.members.length} of {studio.seats} used.
      </p>
      <ul className="mt-4 divide-y divide-line text-sm">
        {studio.members.map((m) => (
          <li key={m.email} className="flex justify-between py-2">
            {m.email}
            {m.role !== "owner" ? (
              <button
                type="button"
                className="text-clay underline"
                onClick={() => {
                  if (!confirm(`Revoke ${m.email}? Their login is deleted instantly.`)) return;
                  void revokeStudioMember({ data: { email: m.email } }).then((r) => {
                    if (r.ok) {
                      toast.success("Seat revoked. Account deleted.");
                      dropRosterEmail(studio.ownerEmail, m.email);
                      void refresh();
                    } else toast.error("Couldn’t revoke");
                  });
                }}
              >
                Revoke
              </button>
            ) : (
              <span className="text-muted">owner</span>
            )}
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void inviteStudioMember({ data: { email, origin: window.location.origin } })
            .then((r) => {
              if (!r.ok) toast.error(r.error);
              else {
                toast.success(`Invite sent to ${r.email}`);
                setEmail("");
                void refresh();
              }
            })
            .finally(() => setBusy(false));
        }}
      >
        <div className="flex-1">
          <Label>Invite work email</Label>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy} className="bg-clay-deep text-clay-fg hover:bg-clay-deep hover:text-clay-fg">
          Add seat
        </Button>
      </form>

      <div className="mt-6 border-t border-line pt-5">
        <h3 className="font-medium">Pay links</h3>
        <p className="mt-1 text-sm text-muted">Where client money lands when a seat copies a pay link.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className={cn(
              "inline-flex h-11 items-center rounded-md px-4 text-sm font-semibold ring-1 ring-clay",
              firm
                ? "bg-clay-deep text-clay-fg ring-clay-deep"
                : "bg-sheet text-clay hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep",
            )}
            onClick={() => {
              if (firm) return;
              if (
                !confirm(
                  "Firm Stripe: pay links go to the company. The floor and People are shared again. Personal Stripe on other seats disconnects. Switch?",
                )
              )
                return;
              void setStudioPayoutMode({ data: { mode: "firm" } }).then((r) => {
                if (r.ok) {
                  toast.success("Pay links go to the firm Stripe. Floor and People are shared.");
                  window.dispatchEvent(new Event("letterdue-studio"));
                  void refresh();
                } else toast.error(r.error);
              });
            }}
          >
            Firm Stripe
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex h-11 items-center rounded-md px-4 text-sm font-semibold ring-1 ring-clay",
              !firm
                ? "bg-clay-deep text-clay-fg ring-clay-deep"
                : "bg-sheet text-clay hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep",
            )}
            onClick={() => {
              if (!firm) return;
              if (
                !confirm(
                  "Each seat: everyone connects their own Stripe. The floor and shared People turn off. Each login is a private Pro desk. Switch?",
                )
              )
                return;
              void setStudioPayoutMode({ data: { mode: "each" } }).then((r) => {
                if (r.ok) {
                  toast.success("Each seat is a private Pro desk. Floor and People are off.");
                  window.dispatchEvent(new Event("letterdue-studio"));
                  void refresh();
                } else toast.error(r.error);
              });
            }}
          >
            Each seat
          </button>
        </div>
        <p className="mt-2 text-sm text-muted">
          {firm
            ? "Every seat’s pay link deposits to the Stripe connected on this login. The floor and People are shared. Seats follow this shop’s nudge clock."
            : "Each seat is a private Pro desk — own Stripe, own People, own nudges. The floor stays off until you switch back to Firm Stripe."}
        </p>
      </div>
    </section>
  );
}
