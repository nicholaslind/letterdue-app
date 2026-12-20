import { ChevronDown } from "lucide-react";
import {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "mt-1 h-11 w-full rounded-md bg-sheet px-3 text-sm text-ink ring-1 ring-line outline-none focus:ring-clay",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "mt-1 min-h-24 w-full rounded-md bg-sheet px-3 py-2 text-sm text-ink ring-1 ring-line outline-none focus:ring-clay",
        className,
      )}
      {...props}
    />
  );
}

type Option = { value: string; label: string };

function optionsFrom(children: ReactNode): Option[] {
  const out: Option[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child) || child.type !== "option") return;
    const props = child.props as { value?: string | number; children?: ReactNode; disabled?: boolean };
    if (props.disabled) return;
    const label =
      typeof props.children === "string" || typeof props.children === "number" ? String(props.children) : "";
    const value = props.value != null ? String(props.value) : label;
    out.push({ value, label: label || value });
  });
  return out;
}

export function Select({
  className,
  value,
  onChange,
  children,
  disabled,
  id,
  name,
  "aria-label": ariaLabel,
}: InputHTMLAttributes<HTMLSelectElement>) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const options = useMemo(() => optionsFrom(children), [children]);
  const current = options.find((o) => o.value === String(value ?? "")) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (next: string) => {
    onChange?.({ target: { value: next, name: name ?? "" } } as unknown as ChangeEvent<HTMLSelectElement>);
    setOpen(false);
  };

  return (
    <div ref={root} className={cn("relative mt-1", className)}>
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-md bg-sheet px-3 text-left text-sm font-semibold text-clay ring-1 ring-clay outline-none hover:bg-clay-deep hover:text-clay-fg hover:ring-clay-deep focus:ring-clay-deep disabled:opacity-50"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="min-w-0 truncate">{current?.label ?? ""}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition", open && "rotate-180")} />
      </button>
      {open ? (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 max-h-60 w-full min-w-full overflow-auto rounded-md bg-sheet py-1 shadow-[var(--shadow-sheet)] ring-1 ring-clay"
        >
          {options.map((opt) => {
            const active = opt.value === String(value ?? "");
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  className={cn(
                    "flex w-full px-3 py-2 text-left text-sm",
                    active ? "bg-clay-deep text-clay-fg" : "text-ink hover:bg-[#ead4cf]",
                  )}
                  onClick={() => pick(opt.value)}
                >
                  {opt.label}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
