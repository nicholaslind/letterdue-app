import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { StudioSeats } from "@/components/studio-seats";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient, signOut } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { loadMyPro, loadMyStudio, loadStudioBoard, pushMyDesk, runMyNudges, startPortal, startPayoutConnect, startPayoutDashboard } from "@/lib/billing";
import { pdfFromInvoice } from "@/lib/invoice-pdf";
import { invoiceTotals } from "@/lib/money";
import { downloadDeskCsv, downloadFloorCsv } from "@/lib/invoice-csv";
import { REMINDER_DAYS, remindersOf } from "@/lib/reminders";
import { useLetterdue } from "@/lib/store";
import { readStudioFlags, rememberStudio } from "@/lib/studio-flags";

export const Route = createFileRoute("/app/account")({ component: AccountPage });

function AccountPage() {
  const settings = useLetterdue((s) => s.settings);
  const invoices = useLetterdue((s) => s.invoices);
  const leaveAccount = useLetterdue((s) => s.leaveAccount);
  const { user, isPending } = useCurrentUserState();
  const [signingOut, setSigningOut] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [canBill, setCanBill] = useState(false);
  const [payoutReady, setPayoutReady] = useState(false);
  const [canManagePayouts, setCanManagePayouts] = useState(false);
  const [payoutOwnerEmail, setPayoutOwnerEmail] = useState("");
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [studioRole, setStudioRole] = useState<"owner" | "member" | null>(() => readStudioFlags().role);
  const [hideFloor, setHideFloor] = useState(() => readStudioFlags().payoutMode === "each");
  const [floorBusy, setFloorBusy] = useState(false);

  useEffect(() => {
    void loadMyPro()
      .then((r) => {
        setCanBill(Boolean(r.canBill));
        setPayoutReady(Boolean(r.payoutReady));
        setCanManagePayouts(r.canManagePayouts !== false);
        setPayoutOwnerEmail(r.payoutOwnerEmail ?? "");
        setStudioRole(r.studioRole);
        setHideFloor(Boolean(r.hideFloor));
        if (r.studioRole) {
          rememberStudio({ role: r.studioRole, sharePeople: readStudioFlags().sharePeople });
        } else {
          rememberStudio(null);
        }
      })
      .catch(() => {
        setCanBill(false);
        setPayoutReady(false);
        setCanManagePayouts(true);
        setPayoutOwnerEmail("");
        setStudioRole(null);
        setHideFloor(false);
        rememberStudio(null);
      });
  }, [user?.id]);

  const exportCsv = () => {
    downloadDeskCsv(invoices);
    toast.success("Desk CSV saved");
  };

  const exportFloor = () => {
    setFloorBusy(true);
    void loadStudioBoard()
      .then((r) => {
        if (!r.studio) {
          toast.error("The floor is for Studio.");
          return;
        }
        downloadFloorCsv(r.rows);
        toast.success("Floor CSV saved");
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Couldn’t load the floor."))
      .finally(() => setFloorBusy(false));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-4xl">Settings</h1>
      {user?.primaryEmail ? <p className="mt-1 text-sm text-muted">This login: {user.primaryEmail}</p> : null}
      <p className="mt-1 text-sm text-muted">
        {studioRole === "owner" ? "Seats, pay links, and billing." : "Pay links and billing."} Letterheads live in The office.
      </p>
      <StudioSeats />
      <NudgeSettings />
      <section className="mt-6 rounded-xl bg-paper-raised p-5 ring-1 ring-line">
        <h2 className="font-display text-2xl">Pro account</h2>
        <p className="mt-1 text-sm text-muted">
          {settings.isPro ? "Watermark is off." : "Free PDFs carry a Letterdue credit. Pro takes it off."}
        </p>
        {settings.isPro && user && !user.isDevFallback ? (
          <div className="mt-4 rounded-md bg-paper-sunken p-4">
            <p className="font-medium">Invoice pay links</p>
            <p className="mt-1 text-sm text-muted">
              {!canManagePayouts
                ? `Pay links deposit to the firm Stripe (${payoutOwnerEmail || "the owner"}). You can’t connect a different one.`
                : payoutReady
                  ? "Clients pay your Stripe. Letterdue only marks the invoice paid."
                  : "Connect Stripe so pay links deposit to you — not Letterdue."}
            </p>
            {canManagePayouts ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={payoutBusy}
                  className="bg-clay-deep text-clay-fg ring-clay-deep hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
                  onClick={() => {
                    setPayoutBusy(true);
                    void startPayoutConnect({ data: { origin: window.location.origin } })
                      .then((r) => {
                        if (r.url) window.location.assign(r.url);
                        else toast.error(r.message || "Couldn’t open Stripe Connect.");
                      })
                      .finally(() => setPayoutBusy(false));
                  }}
                >
                  {payoutReady ? "Update payouts" : payoutBusy ? "Opening…" : "Connect Stripe to get paid"}
                </Button>
                {payoutReady ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={payoutBusy}
                    className="bg-clay-deep text-clay-fg ring-clay-deep hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
                    onClick={() => {
                      setPayoutBusy(true);
                      void startPayoutDashboard()
                        .then((r) => {
                          if (r.url) window.location.assign(r.url);
                          else toast.error(r.message || "Couldn’t open Stripe.");
                        })
                        .finally(() => setPayoutBusy(false));
                    }}
                  >
                    Stripe dashboard
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {user && !user.isDevFallback ? (
          <ChangePassword />
        ) : (
          <p className="mt-3 text-sm">
            <Link to="/login" search={{ mode: "in" }} className="text-clay underline">
              Pro sign in
            </Link>{" "}
            to change your password.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {settings.isPro && user && !user.isDevFallback && canBill ? (
            <Button
              variant="outline"
              className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
              disabled={portalBusy}
              onClick={() => {
                setPortalBusy(true);
                void startPortal({ data: { origin: window.location.origin } })
                  .then((r) => {
                    if (r.url) window.location.assign(r.url);
                    else toast.error(r.message || "Couldn’t open billing.");
                  })
                  .finally(() => setPortalBusy(false));
              }}
            >
              Manage billing
            </Button>
          ) : null}
          {settings.isPro ? (
            <>
              <Button variant="outline" className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep" onClick={exportCsv}>
                Desk CSV
              </Button>
              {studioRole && !hideFloor ? (
                <Button variant="outline" className="hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep" disabled={floorBusy} onClick={exportFloor}>
                  {floorBusy ? "Loading floor…" : "Floor CSV"}
                </Button>
              ) : null}
            </>
          ) : (
            <Button asChild>
              <Link to="/pricing">Unlock Pro</Link>
            </Button>
          )}
          {!isPending && user && !user.isDevFallback ? (
            <Button
              variant="secondary"
              disabled={signingOut}
              onClick={() => {
                setSigningOut(true);
                leaveAccount();
                void signOut("/").catch(() => {
                  window.location.href = "/";
                });
              }}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          ) : (
            <Button variant="secondary" asChild>
              <Link to="/login" search={{ mode: "in" }}>Pro sign in</Link>
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

function NudgeSettings() {
  const settings = useLetterdue((s) => s.settings);
  const patchSettings = useLetterdue((s) => s.patchSettings);
  const prefs = remindersOf(settings);
  const flags = readStudioFlags();
  const [busy, setBusy] = useState(false);
  const [followsOwner, setFollowsOwner] = useState(flags.role === "member" && flags.payoutMode !== "each");
  const [ready, setReady] = useState(flags.role === "owner" || flags.role === "member" || flags.payoutMode === "each");
  const [firm, setFirm] = useState<{ from: "you" | "owner"; owner: string; days: number; enabled: boolean } | null>(null);
  const hours = Array.from({ length: 16 }, (_, i) => i + 6);
  const zones = [
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Anchorage",
    "Pacific/Honolulu",
    "UTC",
  ];
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz && !zones.includes(tz)) zones.unshift(tz);
  const labelHour = (h: number) => {
    const am = h < 12;
    const n = h % 12 || 12;
    return `${n}:00 ${am ? "AM" : "PM"}`;
  };
  const save = (patch: Partial<typeof prefs>) => {
    patchSettings({ reminders: { ...prefs, ...patch } });
    window.dispatchEvent(new Event("letterdue-studio"));
  };
  useEffect(() => {
    void loadMyStudio()
      .then((r) => {
        const s = r.studio;
        rememberStudio(s);
        if (!s?.nudgeClock) {
          setFirm(null);
          setFollowsOwner(false);
          setReady(true);
          return;
        }
        const fromOwner = s.nudgeFrom === "owner";
        setFollowsOwner(fromOwner);
        setFirm({
          from: fromOwner ? "owner" : "you",
          owner: s.nudgeOwnerEmail || s.ownerEmail,
          days: s.nudgeClock.days,
          enabled: s.nudgeClock.enabled,
        });
        setReady(true);
      })
      .catch(() => {
        setFirm(null);
        setFollowsOwner(false);
        setReady(true);
      });
  }, []);
  return (
    <section className="mt-6 rounded-xl bg-sheet p-5 ring-1 ring-clay">
      <h2 className="font-display text-2xl">Nudges</h2>
      <p className="mt-1 text-sm text-muted">
        {followsOwner
          ? `The shop clock is ${firm?.owner || "the owner"}’s: ${firm ? (firm.enabled ? `on, ${firm.days} days` : "off") : "on"}. Always / Never on a letter still yours.`
          : firm
            ? "This clock is for every letter on The floor that’s still on Shop. Always / Never on a letter still wins."
            : "Shop is the default for everyone. Always uses these days even if Shop is off. Never skips that person."}
      </p>
      {!settings.isPro ? (
        <Button size="sm" className="mt-4" asChild>
          <Link to="/pricing">Become Pro to nudge</Link>
        </Button>
      ) : !ready || followsOwner ? null : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className={
                prefs.enabled
                  ? "bg-clay-deep text-clay-fg ring-clay-deep hover:bg-clay-deep"
                  : "hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
              }
              onClick={() => {
                if (!prefs.enabled && tz) save({ enabled: true, timezone: tz });
                else save({ enabled: !prefs.enabled });
              }}
            >
              {prefs.enabled ? "On for everyone" : "Off for everyone"}
            </Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <Label>Days after last send</Label>
              <div className="mt-1 grid grid-cols-4 gap-2">
                {REMINDER_DAYS.map((d) => (
                  <Button
                    key={d}
                    type="button"
                    variant="outline"
                    className={
                      prefs.days === d
                        ? "h-11 min-w-0 px-1 bg-clay-deep text-clay-fg ring-clay-deep hover:bg-clay-deep"
                        : "h-11 min-w-0 px-1 hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
                    }
                    onClick={() => save({ days: d })}
                  >
                    {d}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label>Send at</Label>
              <Select className="mt-1" value={String(prefs.hour)} onChange={(e) => save({ hour: Number(e.target.value) })}>
                {hours.map((h) => (
                  <option key={h} value={h}>
                    {labelHour(h)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Time zone</Label>
              <Select className="mt-1" value={prefs.timezone} onChange={(e) => save({ timezone: e.target.value })}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <Button
            className="mt-4 hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (
                !confirm(
                  "This sends every due letter that’s already out — even if you mailed it today. Continue?",
                )
              ) {
                return;
              }
              setBusy(true);
              const state = useLetterdue.getState();
              const open = state.invoices.filter(
                (inv) =>
                  inv.kind === "invoice" &&
                  inv.status === "sent" &&
                  invoiceTotals(inv).balance > 0,
              );
              void (async () => {
                for (const inv of open.slice(0, 8)) {
                  await pdfFromInvoice(inv, state.settings).catch(() => undefined);
                }
                return runMyNudges({ data: { origin: window.location.origin, dueNow: true } });
              })()
                .then((r) => {
                  if ("error" in r && r.error) toast.error(String(r.error));
                  else if (r.sent) toast.success(`Sent ${r.sent} nudge${r.sent === 1 ? "" : "s"}.`);
                  else toast("Nothing was due yet.");
                })
                .catch(() => toast.error("Couldn’t run nudges."))
                .finally(() => setBusy(false));
            }}
          >
            {busy ? "Sending…" : "Send what’s due now"}
          </Button>
        </>
      )}
    </section>
  );
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="mt-4 max-w-sm space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (pw.length < 8) {
          toast.error("New password needs at least 8 characters.");
          return;
        }
        if (pw !== again) {
          toast.error("New passwords don’t match.");
          return;
        }
        setBusy(true);
        void authClient
          .changePassword({ newPassword: pw, currentPassword: current })
          .then(({ error }) => {
            if (error) {
              const msg = error.message || "";
              if (/invalid password|incorrect/i.test(msg)) toast.error("Current password is wrong.");
              else if (/too short/i.test(msg)) toast.error("New password needs at least 8 characters.");
              else if (/credential|not found/i.test(msg)) {
                toast.error("This login doesn’t have a password (Google or X). Use that button to sign in.");
              } else toast.error(msg || "Couldn’t change password.");
              return;
            }
            toast.success("Password updated. Your desk is unchanged.");
            setCurrent("");
            setPw("");
            setAgain("");
            const desk = useLetterdue.getState();
            void pushMyDesk({
              data: {
                json: JSON.stringify({
                  settings: desk.settings,
                  invoices: desk.invoices,
                  clients: desk.clients,
                }),
              },
            }).catch(() => undefined);
          })
          .catch(() => toast.error("Couldn’t change password."))
          .finally(() => setBusy(false));
      }}
    >
      <div>
        <Label>Current password</Label>
        <PasswordInput value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
      </div>
      <div>
        <Label>New password</Label>
        <PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
      </div>
      <div>
        <Label>New password again</Label>
        <PasswordInput value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
      </div>
      <Button type="submit" size="sm" disabled={busy} className="bg-clay-deep text-clay-fg hover:bg-clay-deep hover:text-clay-fg">
        {busy ? "Saving…" : "Save password"}
      </Button>
    </form>
  );
}
