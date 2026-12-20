import { runNudges } from "./nudge.server";
import { runRetainers } from "./retainers.server";

let started = false;

export function startNudgeClock(origin?: string) {
  if (started) return;
  if (typeof window !== "undefined") return;
  started = true;
  const originArg = origin || process.env.APP_ORIGIN || "";
  const tick = () => {
    void runNudges({ origin: originArg || undefined }).catch((err) => {
      console.error("[letterdue] nudge clock", err);
    });
    void runRetainers().catch((err) => {
      console.error("[letterdue] retainer clock", err);
    });
  };
  setTimeout(tick, 25_000);
  setInterval(tick, 15 * 60 * 1000);
}
