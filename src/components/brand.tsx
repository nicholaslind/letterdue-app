import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export function Mark({
  className,
  alt = "",
  light = false,
  style,
}: {
  className?: string;
  alt?: string;
  light?: boolean;
  style?: CSSProperties;
}) {
  return (
    <img
      src={light ? "/mark-light.png" : "/mark.png"}
      alt={alt}
      className={cn("h-10 w-auto select-none", className)}
      style={{ width: "auto", objectFit: "contain", flexShrink: 0, ...style }}
    />
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn("inline-flex shrink-0 flex-col items-center text-clay", className)}
      aria-label="Letterdue — we send together"
    >
      <span className="inline-flex items-end leading-none">
        <Mark className="h-8 sm:h-10" alt="" />
        <span className="-ml-px font-display text-xl leading-none tracking-tight sm:text-[1.7rem]">etterdue</span>
      </span>
      <span className="mt-1 translate-x-0.5 text-[10px] font-medium tracking-[0.2em] text-clay/75 sm:text-[11px]">
        we send together
      </span>
    </Link>
  );
}
