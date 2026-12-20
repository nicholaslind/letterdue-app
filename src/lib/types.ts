export type InvoiceStatus = "draft" | "sent" | "paid" | "void" | "accepted";
export type DocKind = "invoice" | "estimate" | "bid";
export type TemplateId = "atelier" | "ledger" | "bond" | "letterdue";

export type LineItem = {
  id: string;
  description: string;
  qty: number;
  rate: number;
  unit?: "ea" | "hr";
};

export type LogoPlace = {
  x: number;
  y: number;
  w: number;
};

export const DEFAULT_LOGO_PLACE: LogoPlace = { x: 6, y: 5.5, w: 9 };

export function clampLogoPlace(place: LogoPlace): LogoPlace {
  const w = Math.min(36, Math.max(4, Number.isFinite(place.w) ? place.w : DEFAULT_LOGO_PLACE.w));
  const x = Math.min(100 - w, Math.max(0, Number.isFinite(place.x) ? place.x : DEFAULT_LOGO_PLACE.x));
  const y = Math.min(88, Math.max(0, Number.isFinite(place.y) ? place.y : DEFAULT_LOGO_PLACE.y));
  return { x, y, w };
}

export type Letterhead = {
  id: string;
  slot: number;
  name: string;
  color: string;
  layout: TemplateId;
  businessName: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  logoDataUrl?: string;
  logoPlace?: LogoPlace;
  netDays?: number;
};

export type SavedService = {
  id: string;
  description: string;
  rate: number;
};

export type SavedSignature = {
  id: string;
  name: string;
  dataUrl: string;
};

export type Invoice = {
  id: string;
  number: string;
  kind: DocKind;
  status: InvoiceStatus;
  template: TemplateId;
  letterheadId?: string;
  issuedOn: string;
  dueOn: string;
  clientName: string;
  clientEmail: string;
  clientAddress: string;
  lineItems: LineItem[];
  notes: string;
  salesTaxPct: number;
  discount: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
  paidOn?: string;
  amountPaid?: number;
  lastSentAt?: string;
  remind?: ClientRemind;
  stripePaySessions?: string[];
  depositOf?: string;
  remainderOf?: string;
  shareToken?: string;
  mailDraft?: { tone: string; to: string; subject: string; body: string };
  /** Monthly retainer: next month a new draft lands on the desk. */
  repeat?: "month";
  /** Root invoice id for a monthly series. */
  repeatOf?: string;
  jobName?: string;
  jobSite?: string;
  scope?: string;
  exclusions?: string;
  convertedToId?: string;
  convertedFromId?: string;
  acceptedAt?: string;
};

export type ClientRemind = "shop" | "on" | "off";
export type ReminderCadence = 3 | 7 | 14 | 21;

export type ReminderSettings = {
  enabled: boolean;
  days: ReminderCadence;
  hour: number;
  timezone: string;
};

export type Client = {
  id: string;
  name: string;
  email: string;
  address: string;
  remind?: ClientRemind;
  tint?: string;
};

export type Settings = {
  businessName: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  currency: string;
  netDays: number;
  nextNumber: number;
  setAsidePct: number;
  isPro: boolean;
  logoDataUrl?: string;
  logoPlace?: LogoPlace;
  letterheads: Letterhead[];
  activeLetterheadId: string;
  services: SavedService[];
  signatures: SavedSignature[];
  activeSignatureId?: string;
  reminders?: ReminderSettings;
};

export const LETTERHEAD_COLORS = [
  "#9c3f33",
  "#1e3a4c",
  "#3d5a4c",
  "#7e3229",
  "#8a5a2b",
  "#1b1916",
  "#5c3a32",
  "#2a4554",
  "#4a5c4e",
  "#6b4428",
];

/** Creams from the page wash — help / chrome, not People. */
export const CREAM_TINTS = ["#efeae0", "#f7f3eb", "#e7e1d5", "#fffcf7", "#f4efe6", "#d4cdc0"];

export const PERSON_COLORS = LETTERHEAD_COLORS;

export function isLightTint(hex: string) {
  const h = hex.replace("#", "");
  if (h.length < 6) return false;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 >= 170;
}

export function tintFromId(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return PERSON_COLORS[h % PERSON_COLORS.length];
}

export function pickPersonTint(used: string[] = []) {
  const counts = PERSON_COLORS.map((c) => used.filter((u) => u.toLowerCase() === c.toLowerCase()).length);
  const min = Math.min(...counts);
  return PERSON_COLORS[counts.findIndex((n) => n === min)] ?? PERSON_COLORS[0];
}

export function withPersonTint(client: Client, used: string[] = []): Client {
  if (client.tint && PERSON_COLORS.some((c) => c.toLowerCase() === client.tint!.toLowerCase())) return client;
  return { ...client, tint: pickPersonTint(used) };
}
export const MAX_LETTERHEADS = 10;
export const MAX_SIGNATURES = 6;

export function isProTemplate(id: TemplateId) {
  return id === "ledger" || id === "bond";
}

export function isBill(kind: DocKind) {
  return kind === "invoice";
}

export function docNoun(kind: DocKind) {
  if (kind === "bid") return "Bid";
  if (kind === "estimate") return "Estimate";
  return "Invoice";
}

export function paperLayout(id: TemplateId): "atelier" | "ledger" | "bond" {
  return id === "ledger" || id === "bond" ? id : "atelier";
}

export function showsLetterdueMark(template: TemplateId, isPro: boolean, demo?: boolean) {
  if (template === "letterdue") return true;
  if (demo) return false;
  return !isPro;
}

export function letterheadLabel(lh: Pick<Letterhead, "name" | "businessName" | "slot" | "id">) {
  const name = (lh.name || "").trim();
  if (name && !/^[0-9a-f-]{20,}$/i.test(name)) return name;
  const biz = (lh.businessName || "").trim();
  if (biz) return biz;
  return `Letterhead ${lh.slot || ""}`.trim();
}

export function applyLetterhead(settings: Settings, letterhead: Letterhead): Settings {
  return {
    ...settings,
    activeLetterheadId: letterhead.id,
    businessName: letterhead.businessName,
    ownerName: letterhead.ownerName,
    email: letterhead.email,
    phone: letterhead.phone,
    address: letterhead.address,
    logoDataUrl: letterhead.logoDataUrl,
    logoPlace: letterhead.logoPlace,
    netDays: letterhead.netDays ?? 0,
  };
}
