import { pickPersonTint } from "./types";
import type { Client } from "./types";
import { uid } from "./utils";

export function personEmailKey(value: string) {
  const v = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "";
  if (v.endsWith(".example") || v.endsWith(".invalid") || v.endsWith(".test")) return "";
  return v;
}

export function peopleWithEmail(clients: Client[] | null | undefined): Client[] {
  return (clients ?? []).filter((c) => c && personEmailKey(c.email || ""));
}

/** Same email is the same person. Never keeps a row without a real email. */
export function mergePeopleByEmail(lists: Client[][]): Client[] {
  const byMail = new Map<string, Client>();
  for (const list of lists) {
    for (const c of list) {
      const mail = personEmailKey(c.email || "");
      if (!mail) continue;
      const prev = byMail.get(mail);
      const name = (c.name || "").trim();
      const email = (c.email || "").trim();
      const address = (c.address || "").trim();
      if (!prev) {
        byMail.set(mail, {
          id: c.id || uid(),
          name: name || mail.split("@")[0] || mail,
          email,
          address,
          tint: c.tint,
          remind: c.remind,
        });
        continue;
      }
      byMail.set(mail, {
        ...prev,
        name: prev.name.trim() || name,
        email: prev.email.trim() || email,
        address: prev.address.trim() || address,
        tint: prev.tint || c.tint,
        remind: prev.remind ?? c.remind,
      });
    }
  }
  return [...byMail.values()];
}

/** Same email is the same person. Fills blank name/address. Does not invent a row without a real email. */
export function rememberClientOnList(
  clients: Client[],
  letter: { clientName?: string; clientEmail?: string; clientAddress?: string },
): Client[] {
  const email = (letter.clientEmail || "").trim();
  const mail = personEmailKey(email);
  if (!mail) return peopleWithEmail(clients);
  const name = (letter.clientName || "").trim() || mail.split("@")[0] || mail;
  const address = (letter.clientAddress || "").trim();
  const hit = peopleWithEmail(clients).find((c) => personEmailKey(c.email || "") === mail);
  if (hit) {
    const next: Client = {
      ...hit,
      name: hit.name.trim() || name,
      email: hit.email.trim() || email,
      address: hit.address.trim() || address,
    };
    if (next.name === hit.name && next.email === hit.email && next.address === hit.address) {
      return peopleWithEmail(clients);
    }
    return peopleWithEmail(clients).map((c) => (c.id === hit.id ? next : c));
  }
  const row: Client = {
    id: uid(),
    name,
    email,
    address,
    tint: pickPersonTint(clients.map((c) => c.tint || "")),
  };
  return [row, ...peopleWithEmail(clients)];
}
