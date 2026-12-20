import { isFloorLetter, isTourLetter, isTourPerson } from "./samples";
import { getSql } from "./db";
import { pullDesk, pushDesk } from "./desk.server";
import { sendInvoiceEmail } from "./email.server";
import { pdfForSend } from "./invoice-print.server";
import { invoiceTotals, money } from "./money";
import { appendAcceptLink, appendPayLink, reminderCopy, remindersOf } from "./reminders";
import { createInvoicePayUrl } from "./stripe.server";
import type { Client, ClientRemind, Invoice, ReminderSettings, Settings } from "./types";
import { nextInvoiceSeq } from "./utils";
import { mergePeopleByEmail, peopleWithEmail, rememberClientOnList } from "./people-from-letter";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function parseRoster(raw: string | null | undefined): { email: string; role: string }[] {
  try {
    const parsed = JSON.parse(raw || "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row) => {
        if (typeof row === "string") return { email: normalizeEmail(row), role: "member" };
        if (row && typeof row === "object" && "email" in row) {
          const email = normalizeEmail(String((row as { email: unknown }).email ?? ""));
          const role = (row as { role?: unknown }).role === "owner" ? "owner" : "member";
          return { email, role };
        }
        return { email: "", role: "member" };
      })
      .filter((row) => row.email.includes("@"));
  } catch {
    return [];
  }
}

async function snapshotStudioRoster(studioId: number) {
  const sql = await getSql();
  const members = await sql<{ email: string; role: string }>`
    select email, role from studio_members where studio_id = ${studioId} order by role desc, email
  `;
  await sql`update studio_accounts set members_json = ${JSON.stringify(members)} where id = ${studioId}`;
}

async function restoreStudioRoster(studioId: number) {
  const sql = await getSql();
  const rows = await sql<{ members_json: string | null }>`
    select members_json from studio_accounts where id = ${studioId} limit 1
  `;
  const saved = parseRoster(rows[0]?.members_json);
  if (!saved.length) return 0;
  const have = await sql<{ email: string }>`select email from studio_members where studio_id = ${studioId}`;
  const taken = new Set(have.map((row) => row.email));
  let restored = 0;
  for (const row of saved) {
    if (taken.has(row.email)) continue;
    const elsewhere = await sql<{ email: string }>`select email from studio_members where email = ${row.email} limit 1`;
    if (elsewhere[0]) continue;
    await sql`
      insert into studio_members (studio_id, email, role)
      values (${studioId}, ${row.email}, ${row.role === "owner" ? "owner" : "member"})
      on conflict (studio_id, email) do nothing
    `;
    taken.add(row.email);
    restored += 1;
  }
  return restored;
}

async function ensureStudioColumns() {
  const sql = await getSql();
  await sql.query(`alter table studio_accounts add column if not exists payout_mode text not null default 'firm'`).catch(() => undefined);
  await sql.query(`alter table studio_accounts add column if not exists share_people boolean not null default true`).catch(() => undefined);
  await sql.query(`alter table studio_accounts add column if not exists clients_json text not null default '[]'`).catch(() => undefined);
  await sql.query(`alter table studio_accounts add column if not exists next_number integer not null default 1044`).catch(() => undefined);
  await sql.query(`alter table studio_accounts add column if not exists members_json text not null default '[]'`).catch(() => undefined);
  await sql.query(`alter table studio_members add column if not exists hide_floor boolean not null default false`).catch(() => undefined);
  await sql.query(`
    create table if not exists studio_floor_hold (
      studio_id int not null,
      owner_email text not null,
      owner_name text not null default '',
      invoices_json text not null default '[]',
      shop_json text not null default '{}',
      primary key (studio_id, owner_email)
    )
  `).catch(() => undefined);
  await sql.query(`
    create table if not exists studio_letter_nudges (
      studio_id int not null,
      owner_email text not null,
      invoice_id text not null,
      remind text not null,
      updated_at timestamptz not null default now(),
      primary key (studio_id, owner_email, invoice_id)
    )
  `).catch(() => undefined);
  return sql;
}

export async function ensureCompedStudio(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return;
  const { isCompedPro } = await import("./stripe.server");
  if (!isCompedPro(normalized)) return;
  const sql = await ensureStudioColumns();
  await sql`
    insert into pro_entitlements (email, stripe_session_id, plan, status)
    values (${normalized}, ${"comped-studio"}, ${"studio_year"}, ${"active"})
    on conflict (email) do update set plan = ${"studio_year"}, status = ${"active"}
  `.catch(() => undefined);
  const existing = await sql<{ id: number }>`select id from studio_accounts where owner_email = ${normalized} limit 1`;
  let studioId = existing[0]?.id;
  if (!studioId) {
    const inserted = await sql<{ id: number }>`
      insert into studio_accounts (owner_email, seats, plan)
      values (${normalized}, 5, ${"studio_year"})
      returning id
    `;
    studioId = inserted[0]?.id;
  }
  if (!studioId) return;
  await sql`
    insert into studio_members (studio_id, email, role)
    values (${studioId}, ${normalized}, ${"owner"})
    on conflict (studio_id, email) do nothing
  `.catch(() => undefined);
}

export async function loadStudioForEmail(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return { studio: null as null };
  await ensureCompedStudio(normalized).catch(() => undefined);
  const sql = await ensureStudioColumns();
  const owned = await sql<{ id: number; owner_email: string; seats: number; plan: string | null }>`
    select id, owner_email, seats, plan from studio_accounts where owner_email = ${normalized} limit 1
  `;
  let studioId = owned[0]?.id;
  let role: "owner" | "member" | null = owned[0] ? "owner" : null;
  if (!studioId) {
    const seated = await sql<{ studio_id: number; role: string }>`
      select studio_id, role from studio_members where email = ${normalized} limit 1
    `;
    if (seated[0]) {
      studioId = seated[0].studio_id;
      role = seated[0].role === "owner" ? "owner" : "member";
    }
  }
  if (!studioId || !role) return { studio: null };
  await restoreStudioRoster(studioId).catch(() => undefined);
  const accounts = await sql<{
    id: number;
    owner_email: string;
    seats: number;
    plan: string | null;
    payout_mode: string | null;
    share_people: boolean | null;
  }>`
    select id, owner_email, seats, plan, payout_mode, share_people from studio_accounts where id = ${studioId} limit 1
  `;
  const account = accounts[0];
  if (!account) return { studio: null };
  const members = await sql<{ email: string; role: string; hide_floor: boolean | null }>`
    select email, role, hide_floor from studio_members where studio_id = ${studioId} order by role desc, email
  `;
  const mine = members.find((m) => m.email === normalized);
  await snapshotStudioRoster(studioId).catch(() => undefined);
  return {
    studio: {
      id: account.id,
      ownerEmail: account.owner_email,
      seats: account.seats || 5,
      plan: account.plan,
      role,
      payoutMode: account.payout_mode === "each" ? ("each" as const) : ("firm" as const),
      sharePeople: account.payout_mode !== "each",
      hideFloor: account.payout_mode === "each",
      members: members.map((m) => ({ email: m.email, role: m.role, hideFloor: Boolean(m.hide_floor) })),
    },
  };
}

export async function inviteStudioSeat(ownerUserId: string, inviteEmail: string) {
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${ownerUserId} limit 1`;
  const owner = normalizeEmail(users[0]?.email ?? "");
  const invite = normalizeEmail(inviteEmail);
  if (!owner) return { ok: false as const, error: "No email on this login." };
  if (!invite.includes("@")) return { ok: false as const, error: "Need a real work email." };
  const studios = await sql<{ id: number; seats: number }>`
    select id, seats from studio_accounts where owner_email = ${owner} limit 1
  `;
  const studio = studios[0];
  if (!studio) return { ok: false as const, error: "This login doesn’t own a Studio plan." };
  const taken = await sql<{ email: string }>`select email from studio_members where email = ${invite} limit 1`;
  if (taken[0]) return { ok: false as const, error: "That email already has a seat." };
  const count = await sql<{ n: number }>`select count(*)::int as n from studio_members where studio_id = ${studio.id}`;
  if ((count[0]?.n ?? 0) >= (studio.seats || 5)) return { ok: false as const, error: "Studio is full." };
  await sql`insert into studio_members (studio_id, email, role) values (${studio.id}, ${invite}, ${"member"})`;
  await snapshotStudioRoster(studio.id).catch(() => undefined);
  return { ok: true as const, email: invite };
}

export async function restoreStudioSeats(ownerUserId: string, emails: string[]) {
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${ownerUserId} limit 1`;
  const owner = normalizeEmail(users[0]?.email ?? "");
  if (!owner) return { ok: false as const, restored: 0 };
  const studios = await sql<{ id: number; seats: number }>`
    select id, seats from studio_accounts where owner_email = ${owner} limit 1
  `;
  const studio = studios[0];
  if (!studio) return { ok: false as const, restored: 0 };
  const have = await sql<{ email: string }>`select email from studio_members where studio_id = ${studio.id}`;
  const taken = new Set(have.map((row) => row.email));
  let restored = 0;
  for (const raw of emails) {
    const invite = normalizeEmail(raw);
    if (!invite.includes("@") || invite === owner || taken.has(invite)) continue;
    const elsewhere = await sql<{ email: string }>`select email from studio_members where email = ${invite} limit 1`;
    if (elsewhere[0]) continue;
    if (taken.size >= (studio.seats || 5)) break;
    await sql`insert into studio_members (studio_id, email, role) values (${studio.id}, ${invite}, ${"member"})`;
    taken.add(invite);
    restored += 1;
  }
  await snapshotStudioRoster(studio.id).catch(() => undefined);
  return { ok: true as const, restored };
}

export async function revokeStudioSeat(ownerUserId: string, memberEmail: string) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${ownerUserId} limit 1`;
  const owner = normalizeEmail(users[0]?.email ?? "");
  const member = normalizeEmail(memberEmail);
  if (member === owner) return { ok: false as const, error: "You can’t revoke the owner." };
  const studios = await sql<{ id: number }>`select id from studio_accounts where owner_email = ${owner} limit 1`;
  if (!studios[0]) return { ok: false as const, error: "This login doesn’t own a Studio plan." };
  const flags = await sql<{ hide_floor: boolean | null }>`
    select hide_floor from studio_members where studio_id = ${studios[0].id} and email = ${member} limit 1
  `;
  if (!flags[0]?.hide_floor) {
    await snapshotDeskToHold(studios[0].id, member);
  }
  await sql`delete from studio_members where studio_id = ${studios[0].id} and email = ${member}`;
  await sql`delete from "user" where email = ${member}`;
  await sql`delete from desks where email = ${member}`;
  await snapshotStudioRoster(studios[0].id).catch(() => undefined);
  return { ok: true as const };
}

export type StudioBoardRow = {
  ownerEmail: string;
  ownerName: string;
  invoice: Invoice;
  shop: ReminderSettings;
  nudge: ClientRemind;
};

function parseHoldInvoices(raw: string | null | undefined): Invoice[] {
  try {
    const parsed = JSON.parse(raw || "[]") as Invoice[];
    return Array.isArray(parsed) ? parsed.filter((inv) => inv && typeof inv.id === "string") : [];
  } catch {
    return [];
  }
}

async function snapshotDeskToHold(studioId: number, email: string) {
  const sql = await ensureStudioColumns();
  const desk = await pullDesk(email);
  const settings = desk?.settings as Settings | undefined;
  const ownerName = settings?.businessName?.trim() || settings?.ownerName?.trim() || email.split("@")[0];
  const invoices = (desk?.invoices ?? []).filter((inv) => isFloorLetter(inv));
  await sql`
    insert into studio_floor_hold (studio_id, owner_email, owner_name, invoices_json, shop_json)
    values (
      ${studioId},
      ${email},
      ${ownerName},
      ${JSON.stringify(invoices)},
      ${JSON.stringify(remindersOf(settings ?? {}))}
    )
    on conflict (studio_id, owner_email) do update set
      owner_name = excluded.owner_name,
      invoices_json = excluded.invoices_json,
      shop_json = excluded.shop_json
  `;
}

async function readHold(studioId: number, email: string) {
  const sql = await ensureStudioColumns();
  const rows = await sql<{ owner_name: string; invoices_json: string; shop_json: string }>`
    select owner_name, invoices_json, shop_json from studio_floor_hold
    where studio_id = ${studioId} and owner_email = ${email} limit 1
  `;
  if (!rows[0]) return null;
  let shop: ReminderSettings = remindersOf({} as Settings);
  try {
    shop = remindersOf({ reminders: JSON.parse(rows[0].shop_json) } as Settings);
  } catch {
    shop = remindersOf({} as Settings);
  }
  return { ownerName: rows[0].owner_name, invoices: parseHoldInvoices(rows[0].invoices_json), shop };
}

async function writeHold(studioId: number, email: string, ownerName: string, invoices: Invoice[], shop: ReminderSettings) {
  const sql = await ensureStudioColumns();
  await sql`
    insert into studio_floor_hold (studio_id, owner_email, owner_name, invoices_json, shop_json)
    values (${studioId}, ${email}, ${ownerName}, ${JSON.stringify(invoices)}, ${JSON.stringify(shop)})
    on conflict (studio_id, owner_email) do update set
      owner_name = excluded.owner_name,
      invoices_json = excluded.invoices_json,
      shop_json = excluded.shop_json
  `;
}

function eachSeatPrivate(studio: { payoutMode?: "firm" | "each" }, _email?: string) {
  return studio.payoutMode === "each";
}

export async function studioNudgeClock(email: string) {
  const { studio } = await loadStudioForEmail(email);
  const mine = await pullDesk(email);
  const own = remindersOf((mine?.settings as Settings) ?? {});
  if (!studio || studio.role === "owner" || eachSeatPrivate(studio, email)) {
    return { prefs: own, from: "you" as const, ownerEmail: studio?.ownerEmail ?? email };
  }
  const ownerDesk = await pullDesk(studio.ownerEmail);
  return {
    prefs: remindersOf((ownerDesk?.settings as Settings) ?? own),
    from: "owner" as const,
    ownerEmail: studio.ownerEmail,
  };
}

async function loadLetterNudges(studioId: number) {
  const sql = await ensureStudioColumns();
  const rows = await sql<{ owner_email: string; invoice_id: string; remind: string }>`
    select owner_email, invoice_id, remind from studio_letter_nudges where studio_id = ${studioId}
  `;
  const map = new Map<string, ClientRemind>();
  for (const row of rows) {
    if (row.remind === "on" || row.remind === "off" || row.remind === "shop") {
      map.set(`${normalizeEmail(row.owner_email)}:${row.invoice_id}`, row.remind);
    }
  }
  return map;
}

function withLetterNudge(invoice: Invoice, ownerEmail: string, nudges: Map<string, ClientRemind>) {
  const remind = nudges.get(`${normalizeEmail(ownerEmail)}:${invoice.id}`);
  return remind ? { ...invoice, remind } : invoice;
}

export async function letterNudgeMap(email: string) {
  const { studio } = await loadStudioForEmail(email);
  if (!studio) return new Map<string, ClientRemind>();
  return loadLetterNudges(studio.id);
}

export async function saveLetterNudge(userId: string, ownerEmail: string, invoiceId: string, remind: ClientRemind) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio || studio.role !== "owner") {
    return { ok: false as const, error: "Only the owner sets Always / Never." };
  }
  const owner = normalizeEmail(ownerEmail || me);
  if (remind === "shop") {
    await sql`
      delete from studio_letter_nudges
      where studio_id = ${studio.id} and owner_email = ${owner} and invoice_id = ${invoiceId}
    `;
  } else {
    await sql`
      insert into studio_letter_nudges (studio_id, owner_email, invoice_id, remind)
      values (${studio.id}, ${owner}, ${invoiceId}, ${remind})
      on conflict (studio_id, owner_email, invoice_id) do update set
        remind = excluded.remind,
        updated_at = now()
    `;
  }
  const desk = await pullDesk(owner);
  if (desk?.invoices?.some((inv) => inv.id === invoiceId)) {
    const invoices = desk.invoices.map((inv) =>
      inv.id === invoiceId ? { ...inv, remind, updatedAt: new Date().toISOString() } : inv,
    );
    await pushDesk(owner, { settings: desk.settings, invoices, clients: desk.clients });
  }
  return { ok: true as const, remind };
}

export async function loadStudioBoard(userId: string) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio) return { studio: null as null, me, rows: [] as StudioBoardRow[] };
  const live = new Set(
    studio.members.filter((m) => !eachSeatPrivate(studio, m.email)).map((m) => m.email),
  );
  if (!live.has(me) && !eachSeatPrivate(studio, me)) live.add(me);
  const ownerDesk = await pullDesk(studio.ownerEmail);
  const firmShop = remindersOf((ownerDesk?.settings as Settings) ?? {});
  const nudges = await loadLetterNudges(studio.id);
  const rows: StudioBoardRow[] = [];
  const seen = new Set<string>();
  for (const email of live) {
    const desk = await pullDesk(email);
    const settings = desk?.settings as Settings | undefined;
    const ownerName = settings?.businessName?.trim() || settings?.ownerName?.trim() || email.split("@")[0];
    const shop = eachSeatPrivate(studio, email) ? remindersOf((settings ?? {}) as Settings) : firmShop;
    for (const invoice of desk?.invoices ?? []) {
      if (!isFloorLetter(invoice)) continue;
      const key = `${email}:${invoice.id}`;
      seen.add(key);
      const nudged = withLetterNudge(invoice, email, nudges);
      rows.push({
        ownerEmail: email,
        ownerName,
        invoice: nudged,
        shop,
        nudge: nudged.remind === "on" || nudged.remind === "off" ? nudged.remind : (nudges.get(`${normalizeEmail(email)}:${invoice.id}`) ?? "shop"),
      });
    }
  }
  const held = await sql<{ owner_email: string; owner_name: string; invoices_json: string; shop_json: string }>`
    select owner_email, owner_name, invoices_json, shop_json from studio_floor_hold where studio_id = ${studio.id}
  `;
  for (const hold of held) {
    const email = normalizeEmail(hold.owner_email);
    if (live.has(email)) continue;
    let shop: ReminderSettings = remindersOf({} as Settings);
    try {
      shop = remindersOf({ reminders: JSON.parse(hold.shop_json) } as Settings);
    } catch {
      shop = remindersOf({} as Settings);
    }
    for (const invoice of parseHoldInvoices(hold.invoices_json)) {
      if (!isFloorLetter(invoice)) continue;
      const key = `${email}:${invoice.id}`;
      if (seen.has(key)) continue;
      rows.push({
        ownerEmail: email,
        ownerName: hold.owner_name || email.split("@")[0],
        invoice: withLetterNudge(invoice, email, nudges),
        shop,
        nudge: nudges.get(`${email}:${invoice.id}`) ?? invoice.remind ?? "shop",
      });
    }
  }
  rows.sort((a, b) => {
    const ta = a.invoice.createdAt || a.invoice.issuedOn || a.invoice.updatedAt || "";
    const tb = b.invoice.createdAt || b.invoice.issuedOn || b.invoice.updatedAt || "";
    return tb.localeCompare(ta) || b.invoice.id.localeCompare(a.invoice.id);
  });
  return { studio, me, rows };
}

function holdInsteadOfDesk(
  studio: { payoutMode?: "firm" | "each"; members: { email: string; hideFloor?: boolean }[] },
  owner: string,
  held: boolean,
) {
  if (!held) return false;
  const stillSeated = studio.members.some((m) => m.email === owner);
  if (!stillSeated) return true;
  return eachSeatPrivate(studio, owner);
}

async function patchHold(
  studioId: number,
  owner: string,
  map: (invoices: Invoice[]) => Invoice[],
) {
  const hold = await readHold(studioId, owner);
  if (!hold) return { ok: false as const, error: "That letter isn’t on the floor." };
  const invoices = map(hold.invoices);
  await writeHold(studioId, owner, hold.ownerName, invoices, hold.shop);
  return { ok: true as const };
}

export async function recordStudioPayment(userId: string, ownerEmail: string, invoiceId: string, amount: number) {
  const access = await assertStudioAccess(userId, ownerEmail);
  if (!access.ok || !access.studio) return { ok: false as const, error: access.error };
  if (!canEditDesk(access.me, access.owner, access.studio.role)) {
    return { ok: false as const, error: "You can only mark your own letters paid." };
  }
  const apply = (list: Invoice[]) =>
    list.map((inv) => {
      if (inv.id !== invoiceId) return inv;
      const { grand } = invoiceTotals(inv);
      const paid = Math.min(grand, (inv.amountPaid || 0) + Math.max(0, amount));
      const done = paid >= grand - 0.009;
      return {
        ...inv,
        amountPaid: paid,
        status: (done ? "paid" : inv.status === "draft" ? "sent" : inv.status) as Invoice["status"],
        paidOn: done ? new Date().toISOString().slice(0, 10) : inv.paidOn,
        updatedAt: new Date().toISOString(),
      };
    });
  if (holdInsteadOfDesk(access.studio, access.owner, access.held)) {
    return patchHold(access.studio.id, access.owner, apply);
  }
  const desk = await pullDesk(access.owner);
  if (!desk) return { ok: false as const, error: "Nothing saved on that desk yet." };
  await pushDesk(access.owner, { settings: desk.settings, invoices: apply(desk.invoices ?? []), clients: desk.clients });
  return { ok: true as const };
}

async function assertStudioAccess(userId: string, ownerEmail: string) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const owner = normalizeEmail(ownerEmail);
  const { studio } = await loadStudioForEmail(me);
  if (!studio) return { ok: false as const, error: "Studio only.", me, owner, studio: null as null };
  const onMembers = studio.members.some((m) => m.email === owner) || studio.ownerEmail === owner;
  const held = await sql<{ owner_email: string }>`
    select owner_email from studio_floor_hold where studio_id = ${studio.id} and owner_email = ${owner} limit 1
  `;
  if (!onMembers && !held[0]) return { ok: false as const, error: "That desk isn’t on this floor.", me, owner, studio: null as null };
  return { ok: true as const, me, owner, studio, held: Boolean(held[0]) };
}

function canEditDesk(me: string, owner: string, role: "owner" | "member") {
  return role === "owner" || me === owner;
}

export async function voidStudioInvoice(userId: string, ownerEmail: string, invoiceId: string) {
  const access = await assertStudioAccess(userId, ownerEmail);
  if (!access.ok || !access.studio) return { ok: false as const, error: access.error };
  if (!canEditDesk(access.me, access.owner, access.studio.role)) {
    return { ok: false as const, error: "You can only void your own letters." };
  }
  const apply = (list: Invoice[]) =>
    list.map((inv) => (inv.id === invoiceId ? { ...inv, status: "void" as const, updatedAt: new Date().toISOString() } : inv));
  if (holdInsteadOfDesk(access.studio, access.owner, access.held)) {
    return patchHold(access.studio.id, access.owner, apply);
  }
  const desk = await pullDesk(access.owner);
  if (!desk) return { ok: false as const, error: "Nothing saved on that desk yet." };
  await pushDesk(access.owner, { settings: desk.settings, invoices: apply(desk.invoices ?? []), clients: desk.clients });
  return { ok: true as const };
}

export async function deleteStudioInvoice(userId: string, ownerEmail: string, invoiceId: string) {
  const access = await assertStudioAccess(userId, ownerEmail);
  if (!access.ok || !access.studio) return { ok: false as const, error: access.error };
  if (!canEditDesk(access.me, access.owner, access.studio.role)) {
    return { ok: false as const, error: "You can only delete your own letters." };
  }
  const sql = await ensureStudioColumns();
  await sql`
    delete from studio_letter_nudges
    where studio_id = ${access.studio.id} and owner_email = ${access.owner} and invoice_id = ${invoiceId}
  `;
  if (holdInsteadOfDesk(access.studio, access.owner, access.held)) {
    return patchHold(access.studio.id, access.owner, (list) => list.filter((inv) => inv.id !== invoiceId));
  }
  const desk = await pullDesk(access.owner);
  if (!desk) return { ok: false as const, error: "Nothing saved on that desk yet." };
  const invoices = (desk.invoices ?? []).filter((inv) => inv.id !== invoiceId);
  await pushDesk(access.owner, { settings: desk.settings, invoices, clients: desk.clients });
  return { ok: true as const };
}

export async function loadStudioLetter(userId: string, ownerEmail: string, invoiceId: string) {
  const access = await assertStudioAccess(userId, ownerEmail);
  if (!access.ok) return { ok: false as const, error: access.error };
  if (access.studio && holdInsteadOfDesk(access.studio, access.owner, access.held)) {
    const hold = await readHold(access.studio.id, access.owner);
    const invoice = hold?.invoices.find((inv) => inv.id === invoiceId);
    if (!invoice) return { ok: false as const, error: "That letter isn’t on the floor." };
    return { ok: true as const, invoice, settings: null };
  }
  const desk = await pullDesk(access.owner);
  const invoice = desk?.invoices?.find((inv) => inv.id === invoiceId);
  if (!invoice) return { ok: false as const, error: "That letter isn’t on the floor." };
  return { ok: true as const, invoice, settings: desk?.settings ?? null };
}

export async function patchStudioInvoice(
  userId: string,
  ownerEmail: string,
  invoiceId: string,
  patch: { remind?: ClientRemind; lastSentAt?: string; status?: Invoice["status"] },
) {
  const access = await assertStudioAccess(userId, ownerEmail);
  if (!access.ok || !access.studio) return { ok: false as const, error: access.error };
  if (!canEditDesk(access.me, access.owner, access.studio.role)) {
    return { ok: false as const, error: "You can only change your own letters." };
  }
  if (patch.remind && access.studio.role === "owner") {
    const sql = await ensureStudioColumns();
    if (patch.remind === "shop") {
      await sql`
        delete from studio_letter_nudges
        where studio_id = ${access.studio.id} and owner_email = ${access.owner} and invoice_id = ${invoiceId}
      `;
    } else {
      await sql`
        insert into studio_letter_nudges (studio_id, owner_email, invoice_id, remind)
        values (${access.studio.id}, ${access.owner}, ${invoiceId}, ${patch.remind})
        on conflict (studio_id, owner_email, invoice_id) do update set
          remind = excluded.remind,
          updated_at = now()
      `;
    }
  }
  const apply = (list: Invoice[]) => {
    let found = false;
    const invoices = list.map((inv) => {
      if (inv.id !== invoiceId) return inv;
      found = true;
      return { ...inv, ...patch, updatedAt: new Date().toISOString() };
    });
    return { found, invoices };
  };
  if (holdInsteadOfDesk(access.studio, access.owner, access.held)) {
    const hold = await readHold(access.studio.id, access.owner);
    if (!hold) return { ok: false as const, error: "That letter isn’t on the floor." };
    const next = apply(hold.invoices);
    if (!next.found) return { ok: false as const, error: "That letter isn’t on the floor." };
    await writeHold(access.studio.id, access.owner, hold.ownerName, next.invoices, hold.shop);
    return { ok: true as const };
  }
  const desk = await pullDesk(access.owner);
  if (!desk) return { ok: false as const, error: "Nothing saved on that desk yet." };
  const next = apply(desk.invoices ?? []);
  if (!next.found) return { ok: false as const, error: "That letter isn’t on the floor." };
  await pushDesk(access.owner, { settings: desk.settings, invoices: next.invoices, clients: desk.clients });
  return { ok: true as const };
}

export async function resendStudioInvoice(userId: string, ownerEmail: string, invoiceId: string, origin: string) {
  const access = await assertStudioAccess(userId, ownerEmail);
  if (!access.ok || !access.studio) return { ok: false as const, error: access.error };
  if (!canEditDesk(access.me, access.owner, access.studio.role)) {
    return { ok: false as const, error: "You can only send your own letters." };
  }
  const desk = await pullDesk(access.owner);
  if (!desk) return { ok: false as const, error: "Nothing saved on that desk yet." };
  const settings = desk.settings as Settings | undefined;
  if (!settings) return { ok: false as const, error: "Nothing saved on that desk yet." };
  const invoice = desk.invoices?.find((inv) => inv.id === invoiceId);
  if (!invoice) return { ok: false as const, error: "That letter isn’t on the floor." };
  if (invoice.status === "paid" || invoice.status === "void" || invoice.status === "accepted") {
    return { ok: false as const, error: invoice.status === "accepted" ? "They already accepted." : "That letter is closed." };
  }
  const to = invoice.clientEmail.trim();
  if (!to.includes("@")) return { ok: false as const, error: "Add an email on the letter first." };
  const reply = settings.email.trim();
  if (!reply.includes("@")) return { ok: false as const, error: "Add a reply-to email on that desk’s letterhead." };
  const { balance } = invoiceTotals(invoice);
  const today = new Date().toISOString().slice(0, 10);
  const copy = reminderCopy(invoice, settings, invoice.dueOn < today ? "firm" : "polite");
  let text = copy.body;
  if (invoice.kind === "bid" || invoice.kind === "estimate") {
    const { ensureOfferUrl } = await import("./offer.server");
    const url = await ensureOfferUrl(access.owner, invoice, origin);
    text = appendAcceptLink(copy.body, url, invoice.kind);
  } else {
    let payUrl = "";
    try {
      const pay = await createInvoicePayUrl({
        origin: origin.replace(/\/$/, ""),
        amount: balance,
        currency: invoice.currency,
        number: invoice.number,
        invoiceId: invoice.id,
        ownerEmail: access.owner,
      });
      payUrl = pay.url;
    } catch {
      payUrl = "";
    }
    if (payUrl) text = appendPayLink(copy.body, payUrl, money(balance, invoice.currency));
  }
  const pdfBase64 = await pdfForSend(access.owner, invoice, settings);
  const result = await sendInvoiceEmail({
    to,
    subject: copy.subject,
    text,
    replyTo: reply,
    fromName: settings.businessName,
    pdfBase64,
    pdfName: `${invoice.number}.pdf`,
  });
  if (!result.sent) return { ok: false as const, error: result.error || "Couldn’t send." };
  const stamp = new Date().toISOString();
  const invoices = desk.invoices.map((inv) =>
    inv.id === invoiceId
      ? { ...inv, status: inv.status === "draft" ? ("sent" as const) : inv.status, lastSentAt: stamp, updatedAt: stamp }
      : inv,
  );
  const clients = rememberClientOnList((desk.clients as Client[]) ?? [], { ...invoice, clientEmail: to });
  await pushDesk(access.owner, { settings: desk.settings, invoices, clients });
  await upsertStudioPersonFromLetter(access.owner, { ...invoice, clientEmail: to });
  return { ok: true as const, to };
}

export async function setStudioPayoutMode(userId: string, mode: "firm" | "each") {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio || studio.role !== "owner") return { ok: false as const, error: "Only the owner sets payouts." };
  await sql`update studio_accounts set payout_mode = ${mode} where id = ${studio.id}`;
  if (mode === "firm") {
    await sql`update studio_members set hide_floor = ${false} where studio_id = ${studio.id}`;
    await sql`delete from studio_floor_hold where studio_id = ${studio.id}`;
    const rows = await sql<{ clients_json: string | null }>`
      select clients_json from studio_accounts where id = ${studio.id} limit 1
    `;
    const existing = parseClients(rows[0]?.clients_json).filter((c) => !isTourPerson(c));
    const seeded: Client[][] = [existing];
    for (const member of studio.members) {
      const desk = await pullDesk(member.email);
      if (desk?.clients && Array.isArray(desk.clients)) seeded.push(desk.clients as Client[]);
    }
    const clients = mergeClients(seeded);
    await sql`update studio_accounts set clients_json = ${JSON.stringify(clients)}, share_people = ${true} where id = ${studio.id}`;
    for (const member of studio.members) {
      if (member.email === studio.ownerEmail) continue;
      await sql`delete from payout_accounts where email = ${member.email}`;
    }
  } else {
    await sql`update studio_members set hide_floor = ${true} where studio_id = ${studio.id}`;
    await sql`update studio_accounts set share_people = ${false} where id = ${studio.id}`;
  }
  return { ok: true as const, payoutMode: mode };
}

export async function setStudioFloorHidden(userId: string, hide: boolean) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio) return { ok: false as const, error: "Studio only." };
  if (hide && studio.payoutMode !== "each") {
    return { ok: false as const, error: "The owner has to switch Pay links to Each seat first." };
  }
  if (hide) await snapshotDeskToHold(studio.id, me);
  else {
    await sql`delete from studio_floor_hold where studio_id = ${studio.id} and owner_email = ${me}`;
  }
  await sql`update studio_members set hide_floor = ${hide} where studio_id = ${studio.id} and email = ${me}`;
  return { ok: true as const, hideFloor: hide };
}

export async function setStudioSharePeople(userId: string, share: boolean) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio || studio.role !== "owner") return { ok: false as const, error: "Only the owner sets shared people." };
  if (share) {
    const rows = await sql<{ clients_json: string | null }>`
      select clients_json from studio_accounts where id = ${studio.id} limit 1
    `;
    const existing = parseClients(rows[0]?.clients_json).filter((c) => !isTourPerson(c));
    const seeded: Client[][] = [existing];
    for (const member of studio.members) {
      const desk = await pullDesk(member.email);
      if (desk?.clients && Array.isArray(desk.clients)) seeded.push(desk.clients as Client[]);
    }
    const clients = mergeClients(seeded);
    await sql`update studio_accounts set clients_json = ${JSON.stringify(clients)} where id = ${studio.id}`;
  }
  await sql`update studio_accounts set share_people = ${share} where id = ${studio.id}`;
  return { ok: true as const, sharePeople: share };
}

function parseClients(raw: string | null | undefined): Client[] {
  try {
    const parsed = JSON.parse(raw || "[]") as Client[];
    return Array.isArray(parsed) ? peopleWithEmail(parsed) : [];
  } catch {
    return [];
  }
}

function mergeClients(lists: Client[][]) {
  return mergePeopleByEmail(lists).sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadStudioClients(userId: string) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio) return { studio: null as null, sharePeople: false, clients: [] as Client[] };
  const sharePeople = studio.sharePeople !== false;
  if (!sharePeople) return { studio, sharePeople: false, clients: [] as Client[] };
  const rows = await sql<{ clients_json: string | null }>`
    select clients_json from studio_accounts where id = ${studio.id} limit 1
  `;
  let clients = parseClients(rows[0]?.clients_json).filter((c) => !isTourPerson(c));
  if (!clients.length) {
    const seeded: Client[][] = [];
    for (const member of studio.members) {
      const desk = await pullDesk(member.email);
      if (desk?.clients && Array.isArray(desk.clients)) seeded.push(desk.clients as Client[]);
    }
    clients = mergeClients(seeded);
    if (clients.length) {
      await sql`update studio_accounts set clients_json = ${JSON.stringify(clients)} where id = ${studio.id}`;
    }
  }
  return { studio, sharePeople: true, clients };
}

export async function saveStudioClients(userId: string, clients: Client[]) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio) return { ok: false as const, error: "Studio only." };
  if (studio.sharePeople === false) return { ok: false as const, error: "People aren’t shared right now." };
  const clean = mergeClients([clients]);
  await sql`update studio_accounts set clients_json = ${JSON.stringify(clean)} where id = ${studio.id}`;
  return { ok: true as const, clients: clean };
}

export async function upsertStudioPersonFromLetter(
  ownerEmail: string,
  letter: { clientName?: string; clientEmail?: string; clientAddress?: string },
) {
  const sql = await ensureStudioColumns();
  const { studio } = await loadStudioForEmail(normalizeEmail(ownerEmail));
  if (!studio || studio.sharePeople === false) return;
  const rows = await sql<{ clients_json: string | null }>`
    select clients_json from studio_accounts where id = ${studio.id} limit 1
  `;
  const next = rememberClientOnList(parseClients(rows[0]?.clients_json), letter);
  await sql`update studio_accounts set clients_json = ${JSON.stringify(next)} where id = ${studio.id}`;
}

export async function claimStudioInvoiceNumber(userId: string) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio) return { claimed: false as const, seq: 0, numbers: [] as { id: string; number: string }[] };
  const listed = await listUsedInvoiceNumbers(userId);
  const used = listed.numbers.map((row) => row.number);
  const minSeq = nextInvoiceSeq(used, 1);
  if (eachSeatPrivate(studio, me)) {
    return { claimed: true as const, seq: minSeq, numbers: listed.numbers };
  }
  const row = await sql<{ seq: number }>`
    update studio_accounts
    set next_number = greatest(coalesce(next_number, 1), ${minSeq}) + 1
    where id = ${studio.id}
    returning next_number - 1 as seq
  `;
  return { claimed: true as const, seq: row[0]?.seq ?? minSeq, numbers: listed.numbers };
}

export async function listUsedInvoiceNumbers(userId: string) {
  const sql = await ensureStudioColumns();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { studio } = await loadStudioForEmail(me);
  if (!studio) return { studio: false as const, me, numbers: [] as { id: string; number: string }[] };
  if (eachSeatPrivate(studio, me)) {
    const desk = await pullDesk(me);
    return {
      studio: true as const,
      me,
      numbers: (desk?.invoices ?? []).map((inv) => ({ id: inv.id, number: inv.number })),
    };
  }
  const numbers: { id: string; number: string }[] = [];
  for (const member of studio.members) {
    if (eachSeatPrivate(studio, member.email) && member.email !== me) continue;
    const desk = await pullDesk(member.email);
    for (const inv of desk?.invoices ?? []) {
      if (isTourLetter(inv)) continue;
      numbers.push({ id: inv.id, number: inv.number });
    }
  }
  return { studio: true as const, me, numbers };
}

export async function ageStudioOpenLetters(userId: string, days: number) {
  const sql = await getSql();
  const users = await sql<{ email: string }>`select email from "user" where id = ${userId} limit 1`;
  const me = normalizeEmail(users[0]?.email ?? "");
  const { isCompedPro } = await import("./stripe.server");
  if (!isCompedPro(me)) return { ok: false as const, aged: 0 };
  const cadence = days === 3 || days === 14 || days === 21 ? days : 7;
  const when = new Date(Date.now() - cadence * 86_400_000 - 3_600_000).toISOString();
  const stamp = new Date().toISOString();
  const { studio } = await loadStudioForEmail(me);
  const targets = new Set<string>([me]);
  if (studio?.role === "owner") {
    for (const member of studio.members) {
      if (!eachSeatPrivate(studio, member.email)) targets.add(member.email);
    }
  }
  let aged = 0;
  for (const email of targets) {
    const desk = await pullDesk(email);
    if (!desk?.invoices?.length) continue;
    let dirty = false;
    const invoices = desk.invoices.map((inv) => {
      if (inv.status !== "sent") return inv;
      if (isTourLetter(inv)) return inv;
      dirty = true;
      aged += 1;
      return { ...inv, lastSentAt: when, updatedAt: stamp };
    });
    if (dirty) await pushDesk(email, { settings: desk.settings, invoices, clients: desk.clients });
  }
  return { ok: true as const, aged };
}
