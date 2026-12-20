import { formatInvoiceNumber, nextInvoiceSeq } from "./utils";

export function invoiceNumberTaken(number: string, used: string[]) {
  const n = number.trim().toLowerCase();
  if (!n) return false;
  return used.some((u) => u.trim().toLowerCase() === n);
}

export function usedInvoiceNumbers(
  invoices: { id: string; number: string }[],
  extra: { id: string; number: string }[] = [],
  excludeId?: string,
) {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const row of [...invoices, ...extra]) {
    if (excludeId && row.id === excludeId) continue;
    const n = row.number.trim();
    const key = n.toLowerCase();
    if (!n || seen.has(key)) continue;
    seen.add(key);
    out.push(n);
  }
  return out;
}

export function nextFreeInvoiceNumber(kind: string, used: string[], fallback = 1) {
  let seq = nextInvoiceSeq(used, fallback);
  for (let i = 0; i < 800; i++) {
    const candidate = formatInvoiceNumber(kind, seq);
    if (!invoiceNumberTaken(candidate, used)) return candidate;
    seq += 1;
  }
  return formatInvoiceNumber(kind, seq);
}
