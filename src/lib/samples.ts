import type { Client, SavedService } from "./types";
import { withPersonTint } from "./types";

/** Seed letters on a fresh desk. Never belong on The floor. */
export function isTourLetter(invoice: { id?: string }) {
  return typeof invoice.id === "string" && invoice.id.startsWith("inv-demo");
}

export function isTourPerson(client: { id?: string }) {
  return typeof client.id === "string" && client.id.startsWith("c-demo");
}

/** The floor is the shop’s posted work — not a draft still on someone’s desk. */
export function isFloorLetter(invoice: { id?: string; status?: string }) {
  if (isTourLetter(invoice)) return false;
  return invoice.status === "sent" || invoice.status === "paid" || invoice.status === "void" || invoice.status === "accepted";
}

export type SampleBillTo = {
  name: string;
  email: string;
  address: string;
  lines: { description: string; qty: number; rate: number; unit?: "ea" | "hr" }[];
  notes: string;
};

export const SAMPLE_BILL_TO: SampleBillTo[] = [
  {
    name: "Northfield Architects",
    email: "accounts@northfield.example",
    address: "214 Meeting Street\nCharleston, SC 29401",
    lines: [
      { description: "Schematic design, phase one", qty: 1, rate: 4800 },
      { description: "Site visit", qty: 4, rate: 125, unit: "hr" },
    ],
    notes: "Net 14. Thank you.",
  },
  {
    name: "Hale & Company",
    email: "studio@haleandco.example",
    address: "8 East Bay Street\nCharleston, SC 29401",
    lines: [
      { description: "Identity system", qty: 1, rate: 6200 },
      { description: "Stationery, first suite", qty: 1, rate: 900 },
    ],
    notes: "Payable upon receipt.",
  },
  {
    name: "Whitmore Gallery",
    email: "office@whitmore.example",
    address: "41 Broad Street\nCharleston, SC 29401",
    lines: [
      { description: "Exhibition catalog, 48 pages", qty: 1, rate: 3400 },
      { description: "Cover design", qty: 1, rate: 800 },
    ],
    notes: "Paid with thanks.",
  },
  {
    name: "Calder Press",
    email: "print@calderpress.example",
    address: "12 Queen Street\nCharleston, SC 29401",
    lines: [
      { description: "Typesetting, two volumes", qty: 2, rate: 1800 },
      { description: "Proof corrections", qty: 6, rate: 85, unit: "hr" },
    ],
    notes: "Net 14.",
  },
  {
    name: "Linden House",
    email: "hello@lindenhouse.example",
    address: "90 Church Street\nCharleston, SC 29401",
    lines: [
      { description: "Guest stationery", qty: 1, rate: 1600 },
      { description: "Menu suite, season", qty: 1, rate: 720 },
    ],
    notes: "Thank you for the work.",
  },
  {
    name: "Osborne & Wright",
    email: "mail@osbornewright.example",
    address: "33 Broad Street\nCharleston, SC 29401",
    lines: [
      { description: "Letterhead and envelope", qty: 1, rate: 2400 },
      { description: "Second run", qty: 1, rate: 380 },
    ],
    notes: "Net 30.",
  },
  {
    name: "Vesper Studio",
    email: "desk@vesper.example",
    address: "5 Vendue Range\nCharleston, SC 29401",
    lines: [
      { description: "Website, eight pages", qty: 1, rate: 5400 },
      { description: "Art direction", qty: 2, rate: 850 },
    ],
    notes: "Fifty percent to begin.",
  },
  {
    name: "The Marlowe Room",
    email: "host@marloweroom.example",
    address: "16 State Street\nCharleston, SC 29401",
    lines: [
      { description: "Seasonal menu", qty: 1, rate: 680 },
      { description: "Wine list", qty: 1, rate: 420 },
    ],
    notes: "Due on delivery.",
  },
  {
    name: "Easton Interiors",
    email: "studio@easton.example",
    address: "27 King Street\nCharleston, SC 29401",
    lines: [
      { description: "Presentation boards", qty: 4, rate: 320 },
      { description: "Consultation", qty: 4, rate: 125, unit: "hr" },
    ],
    notes: "Net 14.",
  },
  {
    name: "Birch Foundation",
    email: "gifts@birch.example",
    address: "100 Meeting Street\nCharleston, SC 29401",
    lines: [
      { description: "Annual report", qty: 1, rate: 4200 },
      { description: "Donor letter", qty: 1, rate: 480 },
    ],
    notes: "With thanks.",
  },
  {
    name: "Quill & Rowan",
    email: "studio@quillrowan.example",
    address: "3 Tradd Street\nCharleston, SC 29401",
    lines: [
      { description: "Monogram suite", qty: 1, rate: 2100 },
      { description: "Wax seal, first order", qty: 1, rate: 180 },
    ],
    notes: "Net 14.",
  },
  {
    name: "Ashford Atelier",
    email: "hello@ashford.example",
    address: "22 Church Street\nCharleston, SC 29401",
    lines: [
      { description: "Lookbook, twenty pages", qty: 1, rate: 3800 },
      { description: "Retouching", qty: 8, rate: 95, unit: "hr" },
    ],
    notes: "Payable upon receipt.",
  },
  {
    name: "Pellham Clothiers",
    email: "orders@pellham.example",
    address: "54 King Street\nCharleston, SC 29401",
    lines: [
      { description: "Swing tags, season", qty: 1, rate: 920 },
      { description: "Tissue wrap, crest", qty: 1, rate: 340 },
    ],
    notes: "Thank you.",
  },
  {
    name: "Redoubt Coffee",
    email: "shop@redoubt.example",
    address: "7 Exchange Street\nCharleston, SC 29401",
    lines: [
      { description: "Cup and sleeve", qty: 1, rate: 1600 },
      { description: "Window lettering", qty: 1, rate: 480 },
    ],
    notes: "Due on delivery.",
  },
  {
    name: "Mira Ceramics",
    email: "kiln@mira.example",
    address: "19 Beaufain Street\nCharleston, SC 29401",
    lines: [
      { description: "Stamp and hangtag", qty: 1, rate: 740 },
      { description: "Box liner", qty: 1, rate: 260 },
    ],
    notes: "Net 14.",
  },
  {
    name: "Field & Lantern",
    email: "post@fieldlantern.example",
    address: "61 Society Street\nCharleston, SC 29401",
    lines: [
      { description: "Trail guide, reprint", qty: 1, rate: 1450 },
      { description: "Map fold", qty: 1, rate: 520 },
    ],
    notes: "With thanks.",
  },
];

const STALE_PEOPLE = new Set(
  [
    "kite & co.",
    "north room",
    "mara bell",
    "boudreaux's bait & tackle",
    "thibodeaux & sons boat repair",
    "clotile’s kitchen",
    "clotile's kitchen",
    "tee-jean hebert lawn",
    "mawmaw broussard’s pralines",
    "mawmaw broussard's pralines",
    "alcee fontenot dance hall",
    "pierre “t-boy” guidry",
    "pierre \"t-boy\" guidry",
    "marie’s sac-a-lait camp",
    "marie's sac-a-lait camp",
    "nonc octave’s trailer hitch",
    "nonc octave's trailer hitch",
    "the hebert cousins (all of ’em)",
    "the hebert cousins (all of 'em)",
  ].map((s) => s.toLowerCase()),
);

const STALE_SERVICES = new Set(
  [
    "website design, 8 pages",
    "art direction, day rate",
    "website, 8 pages, plus a photo of the camp",
    "logo refresh — the old one still said and son",
    "logo refresh - the old one still said and son",
    "menu design, laminated so the roux don't get it",
    "crawfish, per sack — ice, beer, and the story",
    "pulling hydrilla off thibodeaux’s motor (again)",
    "pulling hydrilla off thibodeaux's motor (again)",
    "waiting on boudreaux to pick a font",
    "towing the boat. he said the ramp was plenty deep.",
    "gumbo for the cousins who weren’t invited",
    "gumbo for the cousins who weren't invited",
  ].map((s) => s.toLowerCase()),
);

function norm(s: string) {
  return s.trim().toLowerCase().replace(/[’‘]/g, "'");
}

function isStaleService(description: string) {
  return STALE_SERVICES.has(norm(description));
}

export function isStaleDemoName(name: string) {
  return STALE_PEOPLE.has(norm(name));
}

export function isStaleDemoCopy(text: string) {
  return /hydrilla|boudreaux|thibodeaux|mawmaw|gumbo|crawfish|sac-a-lait|fais.?dodo|bayou black/i.test(text);
}

export function billToForSlot(slot: number): SampleBillTo {
  const i = ((Math.max(1, slot) - 1) % SAMPLE_BILL_TO.length + SAMPLE_BILL_TO.length) % SAMPLE_BILL_TO.length;
  return SAMPLE_BILL_TO[i];
}

export function demoPeople(): Client[] {
  const people: Client[] = [];
  for (const slot of [1, 2, 3, 4]) {
    const row = billToForSlot(slot);
    people.push(
      withPersonTint(
        { id: `c-demo-${slot}`, name: row.name, email: row.email, address: row.address },
        people.map((c) => c.tint || ""),
      ),
    );
  }
  return people;
}

export function withDemoPeople(clients: Client[]): Client[] {
  const kept = (clients ?? []).filter((c) => c?.name && !STALE_PEOPLE.has(norm(c.name))).map((c, i, all) =>
    withPersonTint(c, all.slice(0, i).map((row) => row.tint || "")),
  );
  const tour = kept.filter((c) => isTourPerson(c));
  const real = kept.filter((c) => !isTourPerson(c));
  if (real.length >= 3) return kept;
  if (tour.length > 4) {
    return [...real, ...demoPeople().filter((c) => !real.some((r) => r.name.toLowerCase() === c.name.toLowerCase()))];
  }
  if (kept.length >= 3) return kept;
  const have = new Set(kept.map((c) => c.name.trim().toLowerCase()));
  const extra = demoPeople().filter((c) => !have.has(c.name.toLowerCase()));
  return [...kept, ...extra];
}

export function demoServices(): SavedService[] {
  return [
    { id: "svc-1", description: "Design, day rate", rate: 850 },
    { id: "svc-2", description: "Lettering", rate: 420 },
    { id: "svc-3", description: "Typesetting, per page", rate: 45 },
    { id: "svc-4", description: "Consultation, hour", rate: 125 },
    { id: "svc-5", description: "Print management", rate: 280 },
  ];
}

export function withDemoServices(services: SavedService[] | undefined | null): SavedService[] {
  if (services == null) return demoServices();
  const kept = services.filter((s) => s?.description && !isStaleService(s.description));
  if (services.length > 0 && kept.length === 0) return demoServices();
  return kept;
}