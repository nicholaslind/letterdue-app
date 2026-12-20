import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-clay text-clay-fg hover:bg-clay-deep",
        secondary: "bg-sheet text-ink ring-1 ring-ink/20 hover:bg-cream font-semibold",
        outline: "bg-sheet text-clay ring-1 ring-clay hover:bg-clay hover:text-clay-fg font-semibold",
        chip: "bg-sheet text-clay ring-1 ring-clay font-semibold hover:bg-clay hover:text-clay-fg group-hover:bg-sheet group-hover:text-clay group-hover:hover:bg-clay-deep group-hover:hover:text-clay-fg",
        warn: "bg-[#f3e4e0] text-clay-deep ring-1 ring-clay-deep font-semibold hover:bg-[#f3e4e0] hover:text-clay-deep",
        ghost: "text-ink-soft hover:bg-paper-sunken",
        danger: "bg-clay/10 text-clay hover:bg-clay/20",
      },
      size: {
        default: "h-11 px-4",
        sm: "h-9 px-3 text-sm",
        lg: "h-12 px-5",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

/** A real <button>, or asChild to style a Link. Never wrap this in a Link — phones drop the click. */
export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...(asChild ? {} : { type })} {...props} />;
}
