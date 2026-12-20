import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid() {
  return crypto.randomUUID();
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonthsISO(iso: string, months: number) {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate();
  cursor.setUTCDate(Math.min(day, last));
  return cursor.toISOString().slice(0, 10);
}

export function daysBetweenISO(from: string, to: string) {
  const a = new Date(`${from}T12:00:00`).getTime();
  const b = new Date(`${to}T12:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function invoiceSeq(number: string) {
  const m = String(number || "").match(/(\d+)\s*$/);
  return m ? Number(m[1]) : 0;
}

export function formatInvoiceNumber(kind: string, n: number) {
  const prefix = kind === "estimate" ? "EST" : kind === "bid" ? "BID" : "INV";
  return `${prefix}-${String(Math.max(1, n)).padStart(4, "0")}`;
}

export function retitleNumber(number: string, kind: string) {
  const seq = invoiceSeq(number);
  if (!seq) return number;
  if (!/^(INV|EST|BID)-/i.test(number.trim())) return number;
  return formatInvoiceNumber(kind, seq);
}

export function nextInvoiceSeq(numbers: string[], fallback = 1) {
  let max = fallback - 1;
  for (const number of numbers) {
    const n = invoiceSeq(number);
    if (n > max) max = n;
  }
  return max + 1;
}
