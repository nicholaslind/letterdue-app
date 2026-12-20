import { useEffect, useRef, useState } from "react";
import { MarkNudge, MarkNudgeAlways, MarkNudgeNever } from "@/components/letter-marks";
import { cn } from "@/lib/utils";
import { useLetterdue } from "@/lib/store";
import type { ClientRemind, ReminderSettings } from "@/lib/types";

export function NudgeChips({
  value,
  shop,
  locked,
  disabled,
  frozen,
  onPick,
  onLock,
}: {
  value: ClientRemind;
  shop: ReminderSettings;
  locked?: boolean;
  disabled?: boolean;
  frozen?: boolean;
  onPick: (mode: ClientRemind) => void;
  onLock?: () => void;
}) {
  const isPro = useLetterdue((s) => s.settings.isPro);
  const follow = useLetterdue((s) => s.studioNudgeFrozen);
  const followShop = useLetterdue((s) => s.studioNudge);
  const gated = locked || !isPro;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const frozenOn = frozen || follow;
  const shopOn =
    (frozenOn ? followShop || shop : shop || followShop) || {
      enabled: false,
      days: 7,
      hour: 9,
      timezone: "America/Chicago",
    };
  const shown = value === "on" || value === "off" ? value : "shop";
  const shopLive = shown === "shop" && Boolean(shopOn.enabled);
  const live = shown === "on" || shopLive;
  const shopLabel = shopOn.enabled ? `Shop (${shopOn.days}d)` : "Shop (off)";
  const label = frozenOn
    ? shown === "on"
      ? "Always · owner"
      : shown === "off"
        ? "Never · owner"
        : `${shopLabel} · owner`
    : shown === "on"
      ? "Always"
      : shown === "off"
        ? "Never"
        : shopLabel;
  const Mark = shown === "on" ? MarkNudgeAlways : shown === "off" ? MarkNudgeNever : MarkNudge;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    if (gated || frozenOn) setOpen(false);
  }, [gated, frozenOn]);

  return (
    <span ref={box} className={cn("letter-mark-hit", open && "is-open")}>
      <button
        type="button"
        aria-label={gated ? "Nudge · Pro" : `Nudge: ${label}`}
        aria-expanded={open}
        aria-disabled={disabled || frozenOn || undefined}
        className={cn(
          "letter-mark",
          live && shown === "shop" && "letter-mark-nudge-on",
          shown === "on" && "letter-mark-nudge-always",
          shown === "off" && "letter-mark-nudge-off",
          frozenOn && "cursor-default opacity-80",
        )}
        onClick={(e) => {
          e.stopPropagation();
          if (disabled || frozenOn) return;
          if (gated) {
            onLock?.();
            return;
          }
          setOpen((v) => !v);
        }}
      >
        <Mark />
      </button>
      <span className="letter-tip">{gated ? "Nudge · Pro" : `Nudge · ${label}`}</span>
      {open && !gated && !frozenOn ? (
        <div className="nudge-menu" role="menu">
          {(["shop", "on", "off"] as ClientRemind[]).map((mode) => {
            const text = mode === "shop" ? shopLabel : mode === "on" ? "Always" : "Never";
            return (
              <button
                key={mode}
                type="button"
                role="menuitem"
                className={cn(value === mode && "is-on")}
                onClick={(e) => {
                  e.stopPropagation();
                  onPick(mode);
                  setOpen(false);
                }}
              >
                {text}
              </button>
            );
          })}
        </div>
      ) : null}
    </span>
  );
}