import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AuthSlot } from "@/components/auth-slot";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { loadMyStudio } from "@/lib/billing";
import { rememberStudio, readStudioFlags } from "@/lib/studio-flags";
import { useLetterdue } from "@/lib/store";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/app", label: "The desk", studio: false },
  { to: "/app/floor", label: "The floor", studio: true },
  { to: "/app/clients", label: "People", studio: false },
  { to: "/app/tools", label: "Tools", studio: false },
  { to: "/app/settings", label: "The office", studio: false },
  { to: "/app/account", label: "Settings", studio: false },
] as const;

export function AppShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [studio, setStudio] = useState(() => {
    const flags = readStudioFlags();
    return flags.role !== null && flags.payoutMode !== "each";
  });

  useEffect(() => {
    const load = () => {
      void loadMyStudio()
        .then((r) => {
          const s = r.studio;
          rememberStudio(s);
          const hidden = s?.payoutMode === "each";
          setStudio(Boolean(s) && !hidden);
          const frozen = Boolean(s && s.nudgeFrom === "owner");
          const prefs = s?.nudgeClock ?? null;
          const cur = useLetterdue.getState();
          const same =
            cur.studioNudgeFrozen === frozen &&
            JSON.stringify(cur.studioNudge) === JSON.stringify(prefs);
          if (!same) cur.setStudioNudge?.(frozen, prefs);
        })
        .catch(() => {
          rememberStudio(null);
          setStudio(false);
          useLetterdue.getState().setStudioNudge?.(false, null);
        });
    };
    load();
    const tick = window.setInterval(load, 8000);
    window.addEventListener("letterdue-studio", load);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("letterdue-studio", load);
    };
  }, []);

  const items = NAV.filter((item) => !item.studio || studio);

  return (
    <div className="shell min-h-dvh min-w-0">
      <aside className="shell-side w-52 shrink-0 flex-col border-r border-line bg-paper-sunken">
        <div className="px-5 py-5">
          <Wordmark />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-3">
          {items.map((item) => {
            const on = item.to === "/app" ? pathname === "/app" || pathname === "/app/" : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex min-h-11 items-center rounded-md px-3 text-sm font-semibold",
                  on ? "bg-clay text-clay-fg" : "bg-transparent text-clay ring-1 ring-transparent hover:bg-clay hover:text-clay-fg",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-line p-3">
          <AuthSlot />
          <Button className="w-full" size="sm" asChild>
            <Link to="/app/invoice/new">New invoice</Link>
          </Button>
        </div>
      </aside>
      <div className="shell-main min-w-0 flex-1 pb-24">
        <header className="shell-top items-center justify-between gap-3 border-b border-line px-4 py-3">
          <Wordmark />
          <div className="flex shrink-0 items-center gap-1">
            <AuthSlot />
            <Button size="sm" asChild>
              <Link to="/app/invoice/new">New</Link>
            </Button>
          </div>
        </header>
        <nav className="shell-tabs gap-1 overflow-x-auto border-b border-line px-2 py-2">
          {items.map((item) => {
            const on = item.to === "/app" ? pathname === "/app" || pathname === "/app/" : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center rounded-md px-3 text-sm font-semibold",
                  on ? "bg-clay text-clay-fg" : "text-clay hover:bg-clay hover:text-clay-fg",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <Outlet />
      </div>
    </div>
  );
}
