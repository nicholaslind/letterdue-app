import { useLayoutEffect, useRef, type ReactNode } from "react";

/** US Letter scaled to the column. JS scale — Firefox ignores cqi÷in in CSS. */
export function PaperStage({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      const letter = i.offsetWidth || 816;
      const s = Math.min(1, o.clientWidth / Math.max(letter, 1));
      o.style.setProperty("--paper-scale", String(Number.isFinite(s) && s > 0 ? s : 0.5));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [children]);

  return (
    <div ref={outer} className="paper-stage">
      <div ref={inner} className="paper-stage-inner">
        {children}
      </div>
    </div>
  );
}