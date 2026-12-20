import { createRoot } from "react-dom/client";
import JSZip from "jszip";
import { InvoicePaper } from "@/components/invoice-paper";
import { rememberInvoicePrint } from "@/lib/billing";
import { captureInvoicePdf, pdfFilename, triggerBlobDownload } from "@/lib/save-pdf";
import type { Invoice, Settings } from "./types";

async function blobToBase64(blob: Blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Always paints an off-screen US Letter sheet of the chosen template. Never captures the live, scaled preview. */
export async function pdfFromInvoice(invoice: Invoice, settings: Settings, _opts?: { ignoreLive?: boolean }) {
  const host = document.createElement("div");
  host.setAttribute("data-pdf-mount", "1");
  host.style.cssText =
    "position:fixed;left:0;top:0;width:8.5in;height:11in;overflow:hidden;background:#fffcf7;pointer-events:none;z-index:-1;transform:translateX(-120%);";
  document.body.appendChild(host);
  const root = createRoot(host);
  root.render(<InvoicePaper invoice={invoice} settings={settings} printMode />);
  if (document.fonts?.ready) await document.fonts.ready.catch(() => undefined);
  await Promise.all(
    Array.from(host.querySelectorAll("img")).map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.onload = () => resolve(undefined);
        img.onerror = () => resolve(undefined);
      });
    }),
  );
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await new Promise((r) => setTimeout(r, 240));
  try {
    const sheet = host.querySelector<HTMLElement>("[data-invoice-sheet]") ?? host;
    const blob = await captureInvoicePdf(sheet);
    void blobToBase64(blob)
      .then((pdfBase64) => rememberInvoicePrint({ data: { invoiceId: invoice.id, pdfBase64 } }))
      .catch(() => undefined);
    return blob;
  } finally {
    root.unmount();
    host.remove();
  }
}

export function invoicePdfName(invoice: Invoice) {
  return pdfFilename(invoice.number, invoice.kind);
}

/** One PDF each, or a zip when more than three. Same print sheet as Send. */
export async function downloadPreparedPdfs(items: { invoice: Invoice; settings: Settings }[]) {
  if (!items.length) return;
  if (items.length <= 3) {
    for (const item of items) {
      const blob = await pdfFromInvoice(item.invoice, item.settings);
      triggerBlobDownload(blob, invoicePdfName(item.invoice));
    }
    return;
  }
  const zip = new JSZip();
  const used = new Set<string>();
  for (const item of items) {
    let name = invoicePdfName(item.invoice);
    if (used.has(name)) name = name.replace(/\.pdf$/i, `-${item.invoice.id.slice(0, 6)}.pdf`);
    used.add(name);
    zip.file(name, await pdfFromInvoice(item.invoice, item.settings));
  }
  const blob = await zip.generateAsync({ type: "blob" });
  triggerBlobDownload(blob, "letterdue-letters.zip");
}

export async function downloadInvoicePdfs(invoices: Invoice[], settings: Settings) {
  await downloadPreparedPdfs(invoices.map((invoice) => ({ invoice, settings })));
}
