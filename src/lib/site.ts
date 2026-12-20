/** Brand domain — used when we don’t have a public grok.me / letterdue host. */
export const LETTERDUE_ORIGIN = "https://letterdue.com";

function usablePublicOrigin(raw: string) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (host === "letterdue.com" || host === "www.letterdue.com") return "https://letterdue.com";
    if (host.endsWith(".grok.me") || host === "grok.me") return `${u.protocol}//${u.host}`;
    if (host.endsWith(".grok-sandbox.com")) return `${u.protocol}//${u.host}`;
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return `${u.protocol}//${u.host}`;
    return "";
  } catch {
    return "";
  }
}

/** Never a Vercel internal host. Prefer the URL the user actually has open. */
export function publicSiteOrigin(fromClient?: string) {
  return usablePublicOrigin((fromClient || "").trim().replace(/\/$/, "")) || LETTERDUE_ORIGIN;
}
