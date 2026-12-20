# Letterdue — product rules

Paying shops will run on this. Treat every account as live money.

## Never destroy customer value

Do **not** delete, wipe, recreate, or “reset” unless the user **explicitly** clicked that action (Revoke seat, Delete invoice, Delete client, Sign out of *this* login).

Protected forever unless they asked:

- Auth users and passwords
- Studio seats and member emails
- Desks, invoices, bids, estimates, PDFs
- People / clients
- Pay links, Stripe Connect, entitlements
- Nudge / reminder settings
- Letterheads, logos, signatures

A UI or login bug is **not** a reason to rebuild a Studio, drop `studio_members`, or mint a new empty account for an email that already has one.

## Never break Chrome / Brave / Safari

Published grok.me + Chrome/Brave once died with:

`Failed to fetch dynamically imported module: /assets/routes-*.js`

Safari still worked. Preview still worked. The homepage was a **second** JS file. grok.me sends that file with `Access-Control-Allow-Origin: *` **and** a Cloudflare cookie. Chrome refuses it. Safari does not.

**Do not undo the fix.** If Chrome/Brave white-screen or show that module error, you broke this.

Locked in:

- Client **production** build `inlineDynamicImports: true` via `letterdueChromeBundlePlugin` (`apply: "build"` only). Never set `environments.client` in `defineConfig` — that overwrites TanStack’s client env and preview throws `Crawling result not available`.
- `build.modulePreload: false` plus HTML middleware that **only** strips `modulepreload`. A missing preload 404 served as HTML also triggers the same Chrome error.
- `tsr.config.json` `"autoCodeSplitting": false`
- Do **not** rewrite `<script type="module">` (no shim, no tag swap). TanStack hydrates that tag; changing it blanks the page after a flash of SSR.
- Sign-in must **wait for getSession** before opening the desk. Never `location.assign("/app")` as a guest. Never `signOut` immediately before `signIn` on published (that race clears the cookie Chrome needs). Do not bind the login form twice.

When the domain becomes letterdue.com, update the published origin on `/assets` CORS headers. Do not set `Access-Control-Allow-Origin: *` on JS.

Before calling a browser fix done: **published Chrome (computer), published Safari, published phone Chrome/Brave.** Preview-only is not enough.

## How to fix bugs

- Prefer hide/disable/retry over delete.
- `DELETE` / `drop` / `leaveAccount` / `startFresh` only on the row they picked.
- Sign-in, sign-out, republish, and CSS must not touch seats or desks.
- If a list looks empty, **load again** — do not insert a replacement Studio.
- Snapshot (roster, desk JSON) is restore-only: add missing rows, never remove extras.
- A Chrome-only published bug is almost never “fix the React tree.” Check the **exact** module URL on desktop Chrome first.

## If unsure

Stop and ask. Do not “clean up” test data, default invoices, or seats on published.
