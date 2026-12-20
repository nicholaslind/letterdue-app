import { useEffect, useRef, useState, type ReactNode } from "react";

/** Light cream ripples behind the landing hero. Palette-only, no dark fills. */

function isIpad() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPad/.test(ua)) return true;
  const macTouch = /Mac/.test(ua) && navigator.maxTouchPoints > 1;
  return macTouch;
}

function Layer({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={className}>
      <svg viewBox="0 0 2880 800" preserveAspectRatio="none" aria-hidden="true">
        {children}
      </svg>
    </div>
  );
}

const WAVES = [
  { y: 0.18, amp: 0.018, thick: 0.05, speed: 0.22, color: "rgba(247,243,235,0.45)" },
  { y: 0.4, amp: 0.02, thick: 0.055, speed: 0.16, color: "rgba(255,252,247,0.4)" },
  { y: 0.62, amp: 0.016, thick: 0.045, speed: 0.2, color: "rgba(231,225,213,0.35)" },
];

/** iPad never paints the SVG tide — Safari tears those GPU layers. Canvas redraws after sleep. */
function IpadTide({ fixed }: { fixed: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    let raf = 0;
    let live = true;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = "rgba(0,0,0,0)";
      ctx.lineWidth = 0;
    };
    const ribbon = (t: number, spec: (typeof WAVES)[number], w: number, h: number) => {
      const y0 = spec.y * h;
      const amp = spec.amp * h;
      const thick = spec.thick * h;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 12) {
        const y = y0 + Math.sin(x * 0.004 + t * spec.speed) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let x = w; x >= 0; x -= 12) {
        const y = y0 + thick + Math.sin(x * 0.004 + t * spec.speed) * amp * 0.9;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = spec.color;
      ctx.fill();
    };
    const draw = (now: number) => {
      if (!live || document.hidden) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      const t = now / 1000;
      for (const spec of WAVES) ribbon(t, spec, w, h);
      raf = window.requestAnimationFrame(draw);
    };
    const start = () => {
      window.cancelAnimationFrame(raf);
      fit();
      raf = window.requestAnimationFrame(draw);
    };
    const stop = () => window.cancelAnimationFrame(raf);
    start();
    const onVis = () => {
      if (document.hidden) stop();
      else start();
    };
    window.addEventListener("resize", start);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pageshow", start);
    window.addEventListener("focus", start);
    return () => {
      live = false;
      stop();
      window.removeEventListener("resize", start);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pageshow", start);
      window.removeEventListener("focus", start);
    };
  }, []);
  return (
    <div className={fixed ? "hero-tide hero-tide-fixed" : "hero-tide"} aria-hidden="true">
      <canvas ref={ref} className="hero-tide-canvas" />
    </div>
  );
}

export function TideShine() {
  return (
    <div className="hero-tide" aria-hidden="true">
      <Layer className="hero-tide-layer hero-tide-deep">
        <path fill="var(--color-cream)" fillOpacity="0.95" d={ribbon(-80, 88, 420)} />
      </Layer>
      <Layer className="hero-tide-layer hero-tide-mid">
        <path fill="var(--color-paper-raised)" fillOpacity="0.92" d={ribbon(140, 96, 440)} />
      </Layer>
      <Layer className="hero-tide-layer hero-tide-face">
        <path fill="var(--color-sheet)" fillOpacity="0.9" d={ribbon(360, 90, 460)} />
      </Layer>
    </div>
  );
}

export function HeroTide({ fixed = false }: { fixed?: boolean }) {
  const [pad, setPad] = useState(() => typeof window !== "undefined" && isIpad());
  useEffect(() => {
    setPad(isIpad());
  }, []);
  if (pad) return <IpadTide fixed={fixed} />;
  return (
    <div className={fixed ? "hero-tide hero-tide-fixed" : "hero-tide"} aria-hidden="true">
      <Layer className="hero-tide-layer hero-tide-deep">
        <path fill="var(--color-paper-sunken)" fillOpacity="0.55" d={ribbon(70, 46, 88)} />
        <path fill="var(--color-paper-sunken)" fillOpacity="0.48" d={ribbon(310, 58, 96)} />
        <path fill="var(--color-paper-sunken)" fillOpacity="0.52" d={ribbon(560, 50, 90)} />
      </Layer>
      <Layer className="hero-tide-layer hero-tide-mid">
        <path fill="var(--color-paper-raised)" fillOpacity="0.7" d={ribbon(160, 52, 80)} />
        <path fill="var(--color-cream)" fillOpacity="0.65" d={ribbon(430, 64, 86)} />
        <path fill="var(--color-paper-raised)" fillOpacity="0.6" d={ribbon(670, 44, 78)} />
      </Layer>
      <Layer className="hero-tide-layer hero-tide-face">
        <path fill="var(--color-sheet)" fillOpacity="0.72" d={ribbon(20, 40, 70)} />
        <path fill="var(--color-sheet)" fillOpacity="0.68" d={ribbon(250, 55, 74)} />
        <path fill="var(--color-sheet)" fillOpacity="0.7" d={ribbon(500, 48, 72)} />
      </Layer>
      <Layer className="hero-tide-layer hero-tide-ripple">
        <path fill="none" stroke="var(--color-sheet)" strokeOpacity="0.85" strokeWidth="3" d={line(120, 42)} />
        <path fill="none" stroke="var(--color-paper-sunken)" strokeOpacity="0.7" strokeWidth="2.4" d={line(380, 56)} />
        <path fill="none" stroke="var(--color-sheet)" strokeOpacity="0.8" strokeWidth="2.8" d={line(620, 50)} />
      </Layer>
    </div>
  );
}

function ribbon(y: number, amp: number, thick: number) {
  return `${sine(y, amp)} L2880,${y + thick} ${sineRev(y + thick, amp * 0.92)} Z`;
}

function line(y: number, amp: number) {
  return sine(y, amp);
}

function sine(y: number, amp: number) {
  const a = y - amp;
  const b = y + amp;
  const period = (x0: number) => {
    const x = (d: number) => x0 + d;
    return `C${x(180)},${b} ${x(360)},${a} ${x(540)},${y} C${x(720)},${b} ${x(900)},${a} ${x(1080)},${y} C${x(1260)},${b} ${x(1380)},${a + 10} ${x(1440)},${y}`;
  };
  return `M0,${y} ${period(0)} ${period(1440)}`;
}

function sineRev(y: number, amp: number) {
  const a = y - amp;
  const b = y + amp;
  const rev = (x0: number) => {
    const x = (d: number) => x0 + d;
    return `C${x(1380)},${a + 10} ${x(1260)},${b} ${x(1080)},${y} C${x(900)},${a} ${x(720)},${b} ${x(540)},${y} C${x(360)},${a} ${x(180)},${b} ${x(0)},${y}`;
  };
  return `${rev(1440)} ${rev(0)}`;
}
