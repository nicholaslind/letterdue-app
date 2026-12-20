# Letterdue

This repository is a starting point for building your own invoice company site. Letterdue is a working invoice desk: people can write invoices, send them, track who still owes money, and take card payments. This guide walks step by step through everything you need to plug in to get it fully working, matching how the original owner configured it.

You do not need to be an expert. Each section explains the technical words as they come up, then tells you exactly what to copy, where to paste it, and why it matters.

**Never commit real secrets to GitHub.** Passwords, API keys, and database URLs belong in Vercel (or in a local `.env` file that stays on your computer). The examples below use placeholders such as `your-resend-api-key`.

---

## Quick Start

1. **Clone the repo** (copy it onto your computer):

   ```bash
   git clone https://github.com/nicholaslind/letterdue-app.git
   cd letterdue-app
   ```

2. **Create a Vercel project from it.** [Vercel](https://vercel.com) is the hosting service that runs this site on the internet. Sign in, choose **Add New… → Project**, import `nicholaslind/letterdue-app` (or your fork), and leave the framework defaults. The build command in this repo is `npm run build`.

3. **Set the environment variables** listed in [Environment variables](#environment-variables). An environment variable is a named setting the live site reads at startup, such as `RESEND_API_KEY`. In Vercel: open the project → **Settings** → **Environment Variables**. Add each name and value, enable **Production** (and **Preview** if you want preview deploys to work too), then save.

4. **Deploy.** Click **Deploy**. Vercel builds the app, runs database migrations, and gives you a public URL. After you add or change a variable, redeploy so the new values take effect.

The sections below explain how to get each value.

---

## What you are plugging in

| Piece | Why the site needs it |
| --- | --- |
| Postgres database (`DATABASE_URL`) | Stores accounts, invoices, desks, and billing records so they survive deploys. |
| Resend (`RESEND_API_KEY`) | Sends invoice, welcome, and Studio invite email. |
| Stripe | Takes Pro/Studio subscription payments and invoice card payments. |
| Cron secret (`CRON_SECRET`) | Lets Vercel run the hourly reminder job without strangers triggering it. |
| Auth secrets (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`) | Keeps people signed in securely on your live URL. |

A first deploy can come up with only some of these set, but email, paid plans, saved accounts, and automatic reminders will not fully work until the matching values are in place.

---

## Environment variables

Set these in Vercel under **Settings → Environment Variables**. For local experiments, copy `.env.example` to `.env` and fill in the same names. `.env` is gitignored so it is not uploaded.

### Database URL (`DATABASE_URL`)

**Required for a real deployed site.**

`DATABASE_URL` is the connection string for a Postgres database. Postgres is the database this app uses to store users, sessions, invoices, and billing. The string usually looks like:

```text
postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
```

Without `DATABASE_URL`, the app falls back to a local embedded database (PGLite) that is fine for a preview and is the wrong choice for a public company site.

**How to get a Postgres URL**

1. Create a free Postgres database. [Neon](https://neon.tech) is a common choice and works with this app. You can also use Vercel’s Postgres / Neon integration from the Vercel dashboard.
2. Copy the connection string the provider shows you. Prefer the pooled URL if they offer both pooled and direct.
3. Paste it into Vercel as `DATABASE_URL`.

**Migrations during build**

A database migration is a SQL file that creates or updates tables. This project keeps those files in `migrations/` (`0001_auth.sql` through `0010_floor_privacy.sql`). There is no Drizzle config; the schema lives in those SQL files.

`package.json` defines:

```text
"build": "… vite build && npm run db:migrate"
"db:migrate": "node scripts/migrate.mjs"
```

On every Vercel deploy, `npm run build` builds the site and then runs `db:migrate`. That script reads `DATABASE_URL`, applies any migration that has not run yet, and records it in a `_migrations` table so it is safe to run again. If `DATABASE_URL` is missing, the migrate step skips and logs that it skipped.

Set `DATABASE_URL` **before** the first production deploy so the build can create the tables.

### Resend (invoice email)

**Required to send invoice, welcome, and invite email.**

[Resend](https://resend.com) is the email service this app uses. Without a key, the site still runs, but it cannot send mail (`src/lib/email.server.ts` returns that the mailer is not configured).

**Where to get the key**

1. Create an account at [https://resend.com](https://resend.com).
2. Open **API Keys** and create a key. Copy it once; Resend will not show the full key again.
3. Add and verify a domain you own (for example `yourcompany.com`) under **Domains**. Resend will only send from addresses on a domain you have verified.

**Exact environment variable names**

| Name | Required? | What it does |
| --- | --- | --- |
| `RESEND_API_KEY` | Yes, to send email | Secret key the server uses when it calls Resend. |
| `RESEND_FROM` | Optional | Default From address for welcome and Studio invite mail. If unset, the code uses `Letterdue <invoices@letterdue.com>`. |
| `RESEND_INVOICE_FROM` | Optional | From address for invoice mail. If unset, the code uses the shop name plus `<invoices@letterdue.com>`. |

Set them in Vercel the same way as the other variables. After you verify your own domain, set `RESEND_FROM` and `RESEND_INVOICE_FROM` to addresses on that domain, for example:

```text
RESEND_FROM=Your Company <invoices@yourcompany.com>
RESEND_INVOICE_FROM=Your Company <invoices@yourcompany.com>
```

Until you change those, mail still tries to send as `letterdue.com`, which will fail unless that domain is verified in *your* Resend account.

### Stripe keys

**Required for paid Pro/Studio checkout, the billing portal, invoice pay links, and payouts.**

Stripe is the payment processor. This app talks to Stripe **on the server** with the secret key. Checkout pages are created by the server, then the customer is sent to Stripe’s hosted payment page. Because of that, **this codebase never reads a Stripe publishable key**. There is no `STRIPE_PUBLISHABLE_KEY` (or similar) in the source. You will still see a publishable key in the Stripe dashboard; you do not need to paste it into Vercel for this app to work.

**Test mode vs live mode**

Stripe has two separate worlds:

- **Test mode** uses pretend cards. Keys start with `sk_test_` (secret) and `pk_test_` (publishable). No real money moves. Use this while you are setting the clone up.
- **Live mode** charges real cards. Keys start with `sk_live_` and `pk_live_`. Switch to these only when you are ready to take real payments.

Test and live each have their own secret key, webhook secret, and price IDs. Mixing a live secret key with test price IDs will fail.

**Where to get the keys**

1. Create an account at [https://dashboard.stripe.com](https://dashboard.stripe.com).
2. Stay in **Test mode** (toggle in the dashboard) while you configure the clone.
3. Open **Developers → API keys**. Copy the **Secret key**. That is `STRIPE_SECRET_KEY`.
4. Create products and recurring prices that match this app’s plans (`src/lib/plans.ts`): Pro yearly, Pro monthly, Studio yearly, Studio monthly. Copy each Price ID (`price_…`).
5. Turn on **Stripe Connect** (left sidebar → **Connect → Get started**) if you want shops to receive invoice payments in their own Stripe accounts. Invoice pay links use Connect; they are separate from subscription checkout.
6. Turn on the **Customer portal** (Settings → Billing → Customer portal) so paying customers can manage their subscription.

**Exact Stripe environment variable names**

| Name | Required? | What it does |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Yes, for payments | Server secret key (`sk_test_…` or `sk_live_…`). Read in `src/lib/stripe.server.ts`. |
| `STRIPE_WEBHOOK_SECRET` | Yes, for automatic billing updates | Signing secret for the webhook endpoint (see below). |
| `STRIPE_PRICE_YEARLY` | Yes, for a clone | Price ID for Pro yearly. |
| `STRIPE_PRICE_MONTHLY` | Yes, for a clone | Price ID for Pro monthly. |
| `STRIPE_PRICE_STUDIO_YEARLY` | Yes, for Studio checkout | Price ID for Studio yearly. |
| `STRIPE_PRICE_STUDIO_MONTHLY` | Yes, for Studio checkout | Price ID for Studio monthly. |

If the four `STRIPE_PRICE_*` variables are unset, the code falls back to price IDs bundled in `src/lib/stripe.server.ts`. Those IDs belong to the original Letterdue Stripe account. A clone using *your* `STRIPE_SECRET_KEY` must set *your* price IDs, or checkout will fail.

The same file can also read an optional local file, `.grok/stripe.json`, for `secretKey`, the four price IDs, and `webhookSecret`. That folder is gitignored. Environment variables win over the file. For Vercel, set the env vars; you do not need `.grok/stripe.json`.

**Webhooks**

A webhook is a message Stripe sends to your site when something happens, such as “this subscription was paid” or “this invoice checkout completed.” This app listens at:

```text
https://YOUR-VERCEL-DOMAIN/api/stripe/webhook
```

To set it up:

1. In Stripe, open **Developers → Webhooks → Add endpoint**.
2. Paste `https://YOUR-VERCEL-DOMAIN/api/stripe/webhook`.
3. Subscribe to the four events this app handles: `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, and `customer.subscription.deleted`.
4. Copy the endpoint’s **Signing secret** (`whsec_…`).
5. Save it in Vercel as `STRIPE_WEBHOOK_SECRET`.
6. Redeploy.

If the webhook secret is missing, `/api/stripe/webhook` responds that the secret is not set.

Put the Stripe variables in Vercel → **Settings → Environment Variables**, same as the others. Use test values first. When you go live, replace the secret key, webhook secret, and price IDs with the live-mode values and redeploy.

### Hourly reminder job (`CRON_SECRET`)

**Required for automatic invoice reminders on Vercel.**

A cron job is a task that runs on a schedule. `vercel.json` tells Vercel to call this path every hour, at minute 0:

```json
{
  "path": "/api/cron/nudges",
  "schedule": "0 * * * *"
}
```

That route (`src/routes/api/cron/nudges.ts`) sends due invoice reminder emails (“nudges”). It refuses to run unless a secret is configured, so a stranger cannot trigger it.

When `CRON_SECRET` is set, Vercel Cron sends:

```text
Authorization: Bearer <your CRON_SECRET>
```

**How to generate a random secret**

Use a long random string. On a Mac or Linux terminal:

```bash
openssl rand -hex 32
```

That prints 64 hex characters. Treat the result like a password.

**Where to set it**

1. Vercel → your project → **Settings → Environment Variables**.
2. Name: `CRON_SECRET`
3. Value: the random string you generated.
4. Enable Production (and Preview if you use preview deploys).
5. Save and redeploy.

If neither `CRON_SECRET` nor `NUDGE_SECRET` is set, `/api/cron/nudges` returns an error and reminders do not send.

| Name | Required? | What it does |
| --- | --- | --- |
| `CRON_SECRET` | Yes, for Vercel Cron | Shared secret Vercel Cron sends as a Bearer token. |
| `NUDGE_SECRET` | Optional | Extra way to authorize the same nudge route, via `Authorization: Bearer`, the `x-nudge-secret` header, or `?key=`. Leave unset unless you have a separate caller. |

### Sign-in and session secrets

This app uses email-and-password accounts (`src/lib/auth/email-password.ts` has `emailAndPasswordEnabled = true`). Sessions are handled by Better Auth.

| Name | Required? | What it does |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | Yes, on a deployed site | Secret used to sign session cookies. Generate one the same way as `CRON_SECRET` (`openssl rand -hex 32`). If it is missing in local preview, the app invents a temporary secret that disappears on restart. |
| `BETTER_AUTH_URL` | Yes, on a deployed site | Public URL of the site, such as `https://your-project.vercel.app` or `https://yourcompany.com`. Better Auth uses this as its own origin. |
| `PREVIEW_SIGNIN_SECRET` | Optional | Preview sign-in secret for Grok live-preview OAuth (`src/lib/auth/preview.ts`). Preview Google/X sign-in stays off when this is unset. A normal Vercel deploy that uses email and password does not need it. |
| `GROK_AUTH_ISSUER` | Optional | Grok auth broker URL. Defaults to `https://auth.grok.me` when unset. |
| `GROK_AUTH_CLIENT_ID` | Optional | Per-app Grok OAuth client id. Used with the next variable for “Continue with Google / X”. |
| `GROK_AUTH_CLIENT_SECRET` | Optional | Per-app Grok OAuth client secret. Federated Google/X sign-in stays off unless this or `PREVIEW_SIGNIN_SECRET` is set. Email-and-password login still works without it. |
| `VITE_AUTH_ENABLED` | Optional | Set to `false` only to force auth off. Any other value, or leaving it unset, keeps sign-in on. Do not set this to `false` on a public site that has `DATABASE_URL`: protected actions will reject visitors. |

`VITE_` variables can be read by browser code. Never put a secret in a `VITE_` variable.

### Complimentary Pro email list (`COMPED_PRO_EMAILS`)

This is the email allowlist in the codebase. An allowlist is a short list of addresses that get special access. Here, those addresses receive complimentary Pro and a Studio workspace without paying (`src/lib/stripe.server.ts`, function `loadCompedProEmails`).

**Where it lives**

- Environment variable: `COMPED_PRO_EMAILS`
- Listed in `.env.example` as empty: `COMPED_PRO_EMAILS=`
- Read only from that env var. There is no separate allowlist file.

**There are no Yahoo addresses in this public repository.** A search of the source finds no `@yahoo.com` (or other personal) addresses on an allowlist. `.env.example` leaves `COMPED_PRO_EMAILS` blank. If the original owner’s live Vercel project used personal Yahoo addresses in that variable, those values lived only in Vercel, not in git. Treat any such live-only addresses as placeholders: they are the original owner’s mailboxes, not yours.

**How to use your own addresses**

1. Decide which emails should get free Pro/Studio on *your* site (your own inbox, a cofounder, a tester).
2. Write them as one comma-separated line, no spaces required:

   ```text
   you@yourcompany.com,cofounder@yourcompany.com
   ```

3. In Vercel → **Settings → Environment Variables**, add or edit `COMPED_PRO_EMAILS` and paste that line.
4. If you are replacing placeholder addresses from the original owner’s Vercel project, delete those addresses first, then paste yours.
5. Save and redeploy.
6. Sign in with one of those emails. That login should open Pro/Studio without a Stripe subscription. Billing screens will say the login is comped.

Leave `COMPED_PRO_EMAILS` empty if every Pro customer should pay through Stripe.

### Other variables the code reads

These are referenced in `src/` or `scripts/`. Most are optional. Platform and QA variables are not needed for a normal Vercel deploy.

| Name | Required? | What it does |
| --- | --- | --- |
| `APP_ORIGIN` | Optional | Public site origin used when reminder emails need a link. Defaults to `https://letterdue.com` in `src/lib/nudge.server.ts`. Set this to your live URL on a clone, for example `https://your-project.vercel.app`. |
| `NODE_ENV` | Set by the host | `production` on Vercel. The connector helper uses it to decide whether a local access token is allowed. You do not set this yourself. |
| `GROK_PROJECT_ID` | Optional | Grok project id used when verifying gate identity tokens. |
| `GROK_GATE_ORIGIN` | Optional | Explicit origin of the Grok gate that issues identity tokens. |
| `GROK_CONNECTORS_URL` | Optional | Override URL for Grok connector calls. |
| `GROK_CONNECTOR_ACCESS_TOKEN` | Optional, local only | Connector token used only when `NODE_ENV` is not `production`. |
| `VITE_STUN_URLS` | Optional | Comma-separated STUN server URLs for the optional peer-to-peer helper. Defaults to Google and Cloudflare STUN if unset. |
| `VITE_PUBLIC_HOSTNAME` | Optional | Public hostname used by the PWA/install helpers. |
| `VITE_PROJECT_ID` | Optional | Project id written into the Grok branding tags. |
| `VITE_OG_SERVICE_URL` | Optional | Override for the share-card image service URL. |
| `X_CREATOR` | Optional | X/Twitter creator name for share tags. Both `X_CREATOR` and `X_CREATOR_ID` must be set for those tags to appear. |
| `X_CREATOR_ID` | Optional | X/Twitter creator id for share tags. |
| `BROWSER_ALLOW_EXTERNAL_HOST` | Optional, QA only | Set to `1` to let local screenshot scripts open a non-localhost URL. |
| `BROWSER_SMOKE_TIMEOUT_MS` | Optional, QA only | Timeout for `scripts/browser-smoke.mjs`. Default `45000`. |
| `BROWSER_SMOKE_BASELINE` | Optional, QA only | Path to a previous smoke-test verdict JSON. |
| `PREVIEW_THUMBNAIL_TIMEOUT_MS` | Optional, QA only | Timeout for the preview thumbnail script. Default `45000`. |
| `PREVIEW_READY_TIMEOUT_MS` | Optional, QA only | How long `scripts/preview.mjs` waits for the preview server. Default `60000`. |

`.env.example` is the short checklist for local setup. It includes the Resend, cron, preview, complimentary-email, Stripe, database, and auth names above.

---

## Suggested Vercel checklist

Add these before the first production deploy:

**Required for a working clone**

- `DATABASE_URL`
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL`
- `RESEND_API_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_YEARLY`
- `STRIPE_PRICE_MONTHLY`
- `STRIPE_PRICE_STUDIO_YEARLY`
- `STRIPE_PRICE_STUDIO_MONTHLY`
- `CRON_SECRET`

**Strongly recommended on a clone**

- `RESEND_FROM`
- `RESEND_INVOICE_FROM`
- `APP_ORIGIN`
- `COMPED_PRO_EMAILS` (only if you want complimentary accounts)

**Only if you use Grok Google/X sign-in or Grok preview**

- `GROK_AUTH_CLIENT_ID`
- `GROK_AUTH_CLIENT_SECRET`
- `GROK_AUTH_ISSUER`
- `PREVIEW_SIGNIN_SECRET`

After saving variables, redeploy. Then:

1. Open the live URL and confirm the homepage loads.
2. Create a Pro checkout in Stripe test mode and confirm you can create a login with the paid email.
3. Send a test invoice email and confirm it arrives from your Resend domain.
4. In Vercel, confirm the cron job `/api/cron/nudges` is listed under the project’s Cron Jobs.

---

## Local development (optional)

You need Node.js 22.

```bash
git clone https://github.com/nicholaslind/letterdue-app.git
cd letterdue-app
cp .env.example .env
npm install
npm run dev
```

Fill in `.env` with the same names as Vercel. The dev server listens on port 8080. If `DATABASE_URL` is empty, the app uses the local PGLite database and applies `migrations/` on startup.

Useful commands from `package.json`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the local site. |
| `npm run build` | Production build, then `db:migrate`. |
| `npm run db:migrate` | Apply pending SQL files in `migrations/` to `DATABASE_URL`. |
| `npm run typecheck` | Check TypeScript types. |
| `npm test` | Run the repo’s tests. |

---

## Letterdue defaults a clone will still see

This public repo is the Letterdue product. Some defaults still say Letterdue until you change them in a later code pass (this README does not change application code):

- Default mail From addresses use `letterdue.com`.
- Reminder links fall back to `https://letterdue.com` unless `APP_ORIGIN` is set.
- Sign-in trusts `https://letterdue.com` and `https://www.letterdue.com`.
- `vercel.json` sends `/assets` CORS headers for `https://letterdue.com`.
- Plan prices and marketing copy describe Letterdue’s current offer.

Plug in the environment variables first so email, billing, the database, and cron work. Rebranding names, domains, and prices is a separate step.

---

## Need help matching a setting?

If a value is missing, the usual symptom is specific:

- Tables missing or accounts not saving → `DATABASE_URL` was unset during build.
- Invoice email never arrives → `RESEND_API_KEY` or the From domain is wrong.
- Checkout errors about prices → `STRIPE_PRICE_*` still point at another Stripe account, or test/live mode is mixed.
- Paid users do not unlock → `STRIPE_WEBHOOK_SECRET` or the webhook URL is wrong.
- Reminders never send → `CRON_SECRET` is missing, or the deploy did not pick up `vercel.json`.
- Sign-in loops or cookies fail → `BETTER_AUTH_SECRET` or `BETTER_AUTH_URL` is missing or does not match the live URL.
