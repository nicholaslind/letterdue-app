import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useLetterdue } from "@/lib/store";

export function SignaturePad() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settings = useLetterdue((s) => s.settings);
  const addSignature = useLetterdue((s) => s.addSignature);
  const selectSignature = useLetterdue((s) => s.selectSignature);
  const removeSignature = useLetterdue((s) => s.removeSignature);
  const drawing = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height };
  };

  return (
    <section className="mt-6 rounded-xl bg-sheet p-5 ring-1 ring-line">
      <h2 className="font-display text-2xl">Signatures</h2>
      <p className="mt-1 text-sm text-muted">Draw one here. Set a default. Upload is extra.</p>
      <canvas
        ref={canvasRef}
        width={560}
        height={160}
        className="mt-4 h-28 w-full touch-none rounded-md bg-cream ring-1 ring-line"
        onPointerDown={(e) => {
          drawing.current = true;
          const ctx = canvasRef.current?.getContext("2d");
          if (!ctx) return;
          const p = pos(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvasRef.current?.getContext("2d");
          if (!ctx) return;
          const p = pos(e);
          ctx.lineWidth = 2;
          ctx.lineCap = "round";
          ctx.strokeStyle = "#1b1916";
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
        }}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            addSignature(`Sign ${settings.signatures.length + 1}`, canvas.toDataURL("image/png"));
          }}
        >
          Save drawing
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => canvasRef.current?.getContext("2d")?.clearRect(0, 0, 560, 160)}
        >
          Clear
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => addSignature(file.name, String(reader.result));
            reader.readAsDataURL(file);
          }}
        />
        <Button size="sm" variant="outline" type="button" onClick={() => fileRef.current?.click()}>
          Upload
        </Button>
      </div>
      <ul className="mt-4 space-y-2">
        {settings.signatures.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
            <button type="button" className="flex items-center gap-3" onClick={() => selectSignature(s.id)}>
              <img src={s.dataUrl} alt="" className="h-8 bg-cream object-contain" />
              {s.name}
              {settings.activeSignatureId === s.id ? " · default" : ""}
            </button>
            <button type="button" className="text-clay" onClick={() => removeSignature(s.id)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

