import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";

export const startCheckout = createServerFn({ method: "POST" })
  .validator(z.object({ plan: z.enum(["year", "month", "studio_year", "studio_month"]), origin: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { createCheckoutUrl } = await import("./stripe.server");
    return createCheckoutUrl(data);
  });

export const confirmCheckout = createServerFn({ method: "POST" })
  .validator(z.object({ sessionId: z.string().min(4) }))
  .handler(async ({ data }) => {
    const { confirmCheckoutSession } = await import("./stripe.server");
    return confirmCheckoutSession(data.sessionId);
  });

export const canCreateProLogin = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().email() }))
  .handler(async ({ data }) => {
    const { emailHasPro, grantPreviewLogin } = await import("./stripe.server");
    if (await emailHasPro(data.email)) return { allowed: true };
    if (await grantPreviewLogin(data.email)) return { allowed: true };
    return { allowed: false };
  });

export const loadMyPro = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { billingAccess } = await import("./stripe.server");
    return billingAccess(context.userId);
  });

export const sendWelcome = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().email() }))
  .handler(async ({ data }) => {
    const { emailHasPro } = await import("./stripe.server");
    if (!(await emailHasPro(data.email))) return { sent: false };
    const { sendWelcomeEmail } = await import("./email.server");
    return sendWelcomeEmail(data.email);
  });

export const startPortal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ origin: z.string().min(8) }))
  .handler(async ({ context, data }) => {
    const { createBillingPortalUrl } = await import("./stripe.server");
    return createBillingPortalUrl({ userId: context.userId, origin: data.origin });
  });

export const startPayoutConnect = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ origin: z.string().min(8) }))
  .handler(async ({ context, data }) => {
    const { createPayoutOnboardingUrl } = await import("./stripe.server");
    return createPayoutOnboardingUrl({ userId: context.userId, origin: data.origin });
  });

export const startPayoutDashboard = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { createPayoutDashboardUrl } = await import("./stripe.server");
    return createPayoutDashboardUrl({ userId: context.userId });
  });

export const pullMyDesk = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const email = (users[0]?.email ?? "").trim().toLowerCase();
    if (!email) return { json: null as string | null };
    const { pullDesk } = await import("./desk.server");
    const desk = await pullDesk(email);
    return { json: desk ? JSON.stringify(desk) : null };
  });

export const pushMyDesk = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ json: z.string().min(2) }))
  .handler(async ({ context, data }) => {
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const email = (users[0]?.email ?? "").trim().toLowerCase();
    if (!email) return { ok: false };
    const parsed = JSON.parse(data.json) as { settings: unknown; invoices: unknown; clients: unknown };
    const { pushDesk } = await import("./desk.server");
    await pushDesk(email, parsed);
    return { ok: true };
  });

export const mailerStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { mailerConfigured } = await import("./email.server");
  return { ready: mailerConfigured() };
});

export const sendClientInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      to: z.string().email(),
      subject: z.string().min(1).max(200),
      text: z.string().min(1).max(20_000),
      replyTo: z.string().email(),
      fromName: z.string().max(80).optional(),
      pdfBase64: z.string().optional(),
      pdfName: z.string().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { userIdHasPro } = await import("./stripe.server");
    if (!(await userIdHasPro(context.userId))) return { sent: false, error: "Sending from Letterdue is Pro." };
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const sender = (users[0]?.email ?? "").trim().toLowerCase();
    const to = data.to.trim().toLowerCase();
    const recent = await sql<{ n: number }>`
      select count(*)::int as n from email_log
      where kind = ${"invoice"} and sent = true and email = ${to} and created_at > now() - interval '1 hour'
    `;
    if ((recent[0]?.n ?? 0) >= 8) {
      return { sent: false, error: "That’s a lot of sends to that inbox. Wait a bit and try again." };
    }
    const { pullDesk } = await import("./desk.server");
    const desk = sender ? await pullDesk(sender) : null;
    const settings = desk?.settings as { businessName?: string; email?: string } | undefined;
    const fromName = settings?.businessName?.trim() || sender;
    const replyTo = settings?.email?.includes("@") ? settings.email.trim().toLowerCase() : sender;
    const { sendInvoiceEmail } = await import("./email.server");
    return sendInvoiceEmail({ ...data, fromName, replyTo: replyTo || data.replyTo });
  });

export const startInvoicePay = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      origin: z.string().min(8),
      amount: z.number().positive(),
      currency: z.string().min(3),
      number: z.string().min(1),
      invoiceId: z.string().min(1),
    }),
  )
  .handler(async ({ context, data }) => {
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const ownerEmail = (users[0]?.email ?? "").trim().toLowerCase();
    if (!ownerEmail) throw new Error("Sign in so the payment can mark this invoice paid.");
    const { createInvoicePayUrl } = await import("./stripe.server");
    return createInvoicePayUrl({ ...data, ownerEmail });
  });

export const confirmInvoicePay = createServerFn({ method: "POST" })
  .validator(z.object({ sessionId: z.string().min(4) }))
  .handler(async ({ data }) => {
    try {
      const { confirmCheckoutSession } = await import("./stripe.server");
      return confirmCheckoutSession(data.sessionId);
    } catch (err) {
      return {
        paid: false,
        email: "",
        invoiceId: "",
        error: err instanceof Error ? err.message : "Couldn’t confirm that payment.",
      };
    }
  });

export const mintOfferLink = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ invoiceId: z.string().min(1), origin: z.string().min(8) }))
  .handler(async ({ context, data }) => {
    const { mintOfferForUser } = await import("./offer.server");
    return mintOfferForUser(context.userId, data.invoiceId, data.origin);
  });

export const loadOffer = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { loadOffer: read } = await import("./offer.server");
    return read(data.token);
  });

export const acceptOffer = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { acceptOffer: save } = await import("./offer.server");
    return save(data.token);
  });

export const loadMyPayments = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const email = (users[0]?.email ?? "").trim().toLowerCase();
    if (!email) return { payments: [] as { sessionId: string; invoiceId: string; amount: number }[] };
    const { paymentsForEmail } = await import("./stripe-events.server");
    return { payments: await paymentsForEmail(email) };
  });

export const loadMyStudio = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const email = (users[0]?.email ?? "").trim().toLowerCase();
    const { loadStudioForEmail, studioNudgeClock } = await import("./studio.server");
    const loaded = await loadStudioForEmail(email);
    if (!loaded.studio) return loaded;
    const clock = await studioNudgeClock(email);
    return {
      me: email,
      studio: {
        ...loaded.studio,
        nudgeClock: clock.prefs,
        nudgeFrom: clock.from,
        nudgeOwnerEmail: clock.ownerEmail,
      },
    };
  });

export const inviteStudioMember = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ email: z.string().email(), origin: z.string().min(8) }))
  .handler(async ({ context, data }) => {
    const { inviteStudioSeat } = await import("./studio.server");
    const result = await inviteStudioSeat(context.userId, data.email);
    if (!result.ok) return result;
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const { sendStudioInviteEmail } = await import("./email.server");
    const mail = await sendStudioInviteEmail({
      to: result.email,
      origin: data.origin,
      ownerEmail: (users[0]?.email ?? "").trim().toLowerCase(),
    }).catch(() => ({ sent: false }));
    return { ok: true as const, email: result.email, mailed: mail.sent };
  });

export const restoreStudioMembers = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ emails: z.array(z.string().email()).max(20) }))
  .handler(async ({ context, data }) => {
    const { restoreStudioSeats } = await import("./studio.server");
    return restoreStudioSeats(context.userId, data.emails);
  });

export const revokeStudioMember = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ email: z.string().email() }))
  .handler(async ({ context, data }) => {
    const { revokeStudioSeat } = await import("./studio.server");
    return revokeStudioSeat(context.userId, data.email);
  });

export const loadStudioBoard = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { loadStudioBoard: readBoard } = await import("./studio.server");
    return readBoard(context.userId);
  });

export const recordStudioPayment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ ownerEmail: z.string().email(), invoiceId: z.string().min(1), amount: z.number().positive() }))
  .handler(async ({ context, data }) => {
    const { recordStudioPayment: savePay } = await import("./studio.server");
    return savePay(context.userId, data.ownerEmail, data.invoiceId, data.amount);
  });

export const voidStudioInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ ownerEmail: z.string().email(), invoiceId: z.string().min(1) }))
  .handler(async ({ context, data }) => {
    const { voidStudioInvoice: save } = await import("./studio.server");
    return save(context.userId, data.ownerEmail, data.invoiceId);
  });

export const deleteStudioInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ ownerEmail: z.string().email(), invoiceId: z.string().min(1) }))
  .handler(async ({ context, data }) => {
    const { deleteStudioInvoice: save } = await import("./studio.server");
    return save(context.userId, data.ownerEmail, data.invoiceId);
  });

export const patchStudioInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      ownerEmail: z.string().email(),
      invoiceId: z.string().min(1),
      remind: z.enum(["shop", "on", "off"]).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { patchStudioInvoice: save } = await import("./studio.server");
    return save(context.userId, data.ownerEmail, data.invoiceId, { remind: data.remind });
  });

export const resendStudioInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ ownerEmail: z.string().email(), invoiceId: z.string().min(1), origin: z.string().min(8) }))
  .handler(async ({ context, data }) => {
    const { resendStudioInvoice: send } = await import("./studio.server");
    return send(context.userId, data.ownerEmail, data.invoiceId, data.origin);
  });

export const loadStudioLetter = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ ownerEmail: z.string().email(), invoiceId: z.string().min(1) }))
  .handler(async ({ context, data }) => {
    const { loadStudioLetter: read } = await import("./studio.server");
    return read(context.userId, data.ownerEmail, data.invoiceId);
  });

export const setStudioPayoutMode = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ mode: z.enum(["firm", "each"]) }))
  .handler(async ({ context, data }) => {
    const { setStudioPayoutMode: save } = await import("./studio.server");
    return save(context.userId, data.mode);
  });

export const setStudioFloorHidden = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ hide: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { setStudioFloorHidden: save } = await import("./studio.server");
    return save(context.userId, data.hide);
  });

export const setStudioSharePeople = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ share: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { setStudioSharePeople: save } = await import("./studio.server");
    return save(context.userId, data.share);
  });

export const loadStudioClients = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { loadStudioClients: read } = await import("./studio.server");
    return read(context.userId);
  });

export const saveStudioClients = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      clients: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          email: z.string(),
          address: z.string(),
          tint: z.string().optional(),
          remind: z.enum(["shop", "on", "off"]).optional(),
        }),
      ),
    }),
  )
  .handler(async ({ context, data }) => {
    const { saveStudioClients: save } = await import("./studio.server");
    return save(context.userId, data.clients);
  });

export const runMyNudges = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ origin: z.string().min(8), ignoreHour: z.boolean().optional(), dueNow: z.boolean().optional() }))
  .handler(async ({ context, data }) => {
    const { userIdHasPro } = await import("./stripe.server");
    if (!(await userIdHasPro(context.userId))) return { sent: 0, scanned: 0, error: "Nudges are Pro." };
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const email = (users[0]?.email ?? "").trim().toLowerCase();
    if (!email) return { sent: 0, scanned: 0, error: "No email on this login." };
    const { runNudgesForEmail } = await import("./nudge.server");
    return runNudgesForEmail(email, data.origin, data.ignoreHour !== false, data.dueNow === true);
  });

export const rememberInvoicePrint = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ invoiceId: z.string().min(1), pdfBase64: z.string().min(80) }))
  .handler(async ({ context, data }) => {
    const { getSql } = await import("./db");
    const sql = await getSql();
    const users = await sql<{ email: string }>`select email from "user" where id = ${context.userId} limit 1`;
    const email = (users[0]?.email ?? "").trim().toLowerCase();
    if (!email) return { ok: false };
    const { saveInvoicePrint } = await import("./invoice-print.server");
    await saveInvoicePrint(email, data.invoiceId, data.pdfBase64);
    return { ok: true };
  });

export const listUsedInvoiceNumbers = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { listUsedInvoiceNumbers: list } = await import("./studio.server");
    return list(context.userId);
  });

export const ageStudioOpenLetters = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ days: z.union([z.literal(3), z.literal(7), z.literal(14), z.literal(21)]) }))
  .handler(async ({ context, data }) => {
    const { ageStudioOpenLetters: age } = await import("./studio.server");
    return age(context.userId, data.days);
  });

export const claimStudioInvoiceNumber = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { claimStudioInvoiceNumber: claim } = await import("./studio.server");
    return claim(context.userId);
  });
