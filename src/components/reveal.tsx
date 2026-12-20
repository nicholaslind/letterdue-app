import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Scroll-tied reveal. Runs with the scroll, rests when you stop. */

export function Reveal({
  children,
  className,
  delay = 0,
  from = "up",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  from?: "up" | "left" | "right";
}) {
  return (
    <div
      className={cn("land-reveal", `land-reveal-${from}`, className)}
      style={{ "--reveal-start": `${Math.min(delay / 12, 16)}%` } as CSSProperties}
    >
      {children}
    </div>
  );
}
