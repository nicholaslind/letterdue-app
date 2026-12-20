import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Caption for a field. Wrap it and the control in a <label> so the name focuses the box. */
export function Label({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("text-xs font-medium tracking-wide text-muted", className)} {...props} />;
}
