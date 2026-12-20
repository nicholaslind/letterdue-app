import html2canvas from "html2canvas-pro";
import { jsPDF } from "jspdf";

const LETTER_W = 816;
const LETTER_H = 1056;
const LAYOUT_PROP =
  /^(width|height|min-width|max-width|min-height|max-height|inline-size|block-size|transform|transform-origin|margin|margin-top|margin-right|margin-bottom|margin-left|inset|top|left|right|bottom|position)$/;

export function pdfFilename(number: string, kind: string) {
  return `${kind}-${number.replaceAll("/", "-")}.pdf`;
}

function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /safari/i.test(ua) && !/chrome|chromium|android|crios|fxios/i.test(ua);
}

export function usesPdfShare() {
  return isSafari() || isIOS();
}

/** Desktop: real download. iPhone: share sheet (Apple blocks silent downloads). Never replaces the desk. */
export function triggerBlobDownload(blob: Blob, name: string) {
  const type =
    blob.type ||
    (name.endsWith(".zip") ? "application/zip" : name.endsWith(".csv") ? "text/csv;charset=utf-8" : "application/pdf");
  const file = blob instanceof File ? blob : new File([blob], name, { type });
  void (async () => {
    if (isIOS() && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return;
      } catch (err) {
        if ((err as { name?: string }).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    if (isIOS()) a.target = "_blank";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  })();
}

export function printInvoice() {
  document.getElementById("letterdue-print")?.remove();
  const source =
    document.querySelector<HTMLElement>("[data-print-target] [data-invoice-sheet]") ||
    document.querySelector<HTMLElement>("[data-print-target]");
  if (!source) return;

  const holder = document.createElement("div");
  holder.id = "letterdue-print";
  const clone = source.cloneNode(true) as HTMLElement;
  clone.style.width = "8.5in";
  clone.style.height = "11in";
  clone.style.minHeight = "11in";
  clone.style.maxHeight = "11in";
  clone.style.maxWidth = "none";
  clone.style.transform = "none";
  clone.style.overflow = "hidden";
  clone.style.boxShadow = "none";
  holder.appendChild(clone);
  document.body.appendChild(holder);

  const prevTitle = document.title;
  document.title = " ";
  const cleanup = () => {
    document.title = prevTitle;
    holder.remove();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      window.print();
      window.setTimeout(cleanup, 4000);
    });
  });
}

function stampColors(src: HTMLElement, dst: HTMLElement) {
  const srcEls = [src, ...Array.from(src.querySelectorAll<HTMLElement>("*"))];
  const dstEls = [dst, ...Array.from(dst.querySelectorAll<HTMLElement>("*"))];
  const n = Math.min(srcEls.length, dstEls.length);
  for (let i = 0; i < n; i++) {
    const cs = getComputedStyle(srcEls[i]);
    const d = dstEls[i];
    for (const prop of cs) {
      if (LAYOUT_PROP.test(prop)) continue;
      let val = cs.getPropertyValue(prop);
      if (/oklab|oklch|lab\(|lch\(|color-mix|color\(/.test(val)) {
        val = fallbackColor(prop, cs);
      }
      d.style.setProperty(prop, val, cs.getPropertyPriority(prop));
    }
  }
}

function fallbackColor(prop: string, cs: CSSStyleDeclaration) {
  if (prop.includes("background")) return "#fffcf7";
  if (prop === "color") return "#1b1916";
  if (prop.includes("border")) return "#1b1916";
  const rgb = cs.color;
  return /oklab|oklch/.test(rgb) ? "#1b1916" : rgb;
}

function stampImageBoxes(src: HTMLElement, dst: HTMLElement) {
  const srcEls = [src, ...Array.from(src.querySelectorAll<HTMLElement>("*"))];
  const dstEls = [dst, ...Array.from(dst.querySelectorAll<HTMLElement>("*"))];
  const n = Math.min(srcEls.length, dstEls.length);
  for (let i = 0; i < n; i++) {
    if (srcEls[i].tagName !== "IMG") continue;
    const cs = getComputedStyle(srcEls[i]);
    const d = dstEls[i] as HTMLImageElement;
    d.style.height = cs.height;
    d.style.width = cs.width === "auto" ? "auto" : cs.width;
    d.style.maxHeight = cs.maxHeight;
    d.style.maxWidth = cs.maxWidth;
    d.style.objectFit = cs.objectFit || "contain";
    d.style.flexShrink = "0";
    d.style.display = "inline-block";
  }
}

function lockPrintImages(root: HTMLElement) {
  const header = root.querySelector<HTMLElement>("[data-invoice-mark-top]");
  if (header) {
    header.style.height = "40px";
    header.style.minHeight = "40px";
    header.style.maxHeight = "40px";
    header.style.overflow = "hidden";
    header.querySelectorAll("img").forEach((img) => {
      img.style.height = "28px";
      img.style.maxHeight = "28px";
      img.style.width = "auto";
      img.style.objectFit = "contain";
    });
  }
  const footer = root.querySelector<HTMLElement>("[data-invoice-mark]");
  if (footer) {
    footer.style.marginTop = "auto";
    footer.style.width = "100%";
    footer.querySelectorAll("img").forEach((img) => {
      img.style.height = "28px";
      img.style.maxHeight = "28px";
      img.style.width = "auto";
      img.style.objectFit = "contain";
    });
  }
  root.querySelectorAll("img").forEach((img) => {
    if (header?.contains(img) || footer?.contains(img) || img.closest("[data-paper-logo]")) return;
    const h = parseFloat(img.style.height) || img.getBoundingClientRect().height;
    if (h > 0 && h < 220) {
      img.style.height = `${Math.round(h)}px`;
      img.style.maxHeight = `${Math.round(h)}px`;
    }
    img.style.width = "auto";
    img.style.objectFit = "contain";
    img.style.flexShrink = "0";
  });
}

export async function captureInvoicePdf(root: HTMLElement) {
  const sheet = (root.matches("[data-invoice-sheet]") ? root : root.querySelector("[data-invoice-sheet]")) as HTMLElement | null;
  const target = sheet ?? root;
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:0;top:0;width:8.5in;height:11in;overflow:hidden;background:#fffcf7;pointer-events:none;z-index:-1;transform:translateX(-120%);";
  const clone = target.cloneNode(true) as HTMLElement;
  host.appendChild(clone);
  document.body.appendChild(host);
  stampColors(target, clone);
  stampImageBoxes(target, clone);
  clone.style.boxShadow = "none";
  clone.style.width = "8.5in";
  clone.style.minWidth = "8.5in";
  clone.style.maxWidth = "none";
  clone.style.height = "11in";
  clone.style.minHeight = "11in";
  clone.style.maxHeight = "11in";
  clone.style.transform = "none";
  clone.style.display = "flex";
  clone.style.flexDirection = "column";
  clone.style.background = "#fffcf7";
  clone.style.overflow = "hidden";
  lockPrintImages(clone);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    const canvas = await html2canvas(clone, {
      scale: 2,
      backgroundColor: "#fffcf7",
      useCORS: true,
      logging: false,
      width: LETTER_W,
      height: LETTER_H,
      windowWidth: LETTER_W,
      windowHeight: LETTER_H,
      onclone: (_doc, el) => {
        el.style.width = `${LETTER_W}px`;
        el.style.height = `${LETTER_H}px`;
        el.style.overflow = "hidden";
        lockPrintImages(el);
      },
    });
    const img = canvas.toDataURL("image/jpeg", 0.95);
    const pdf = new jsPDF({ unit: "in", format: "letter", orientation: "portrait" });
    pdf.addImage(img, "JPEG", 0, 0, 8.5, 11);
    return pdf.output("blob");
  } finally {
    host.remove();
  }
}