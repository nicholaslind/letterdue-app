import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { getStripe, stripeWebhookSecret } = await import("@/lib/stripe.server");
        const secret = stripeWebhookSecret();
        const raw = await request.text();
        if (!secret) {
          return new Response("Webhook secret isn’t set. Add it in Stripe, then republish.", { status: 501 });
        }
        const sig = request.headers.get("stripe-signature");
        if (!sig) return new Response("Missing signature", { status: 400 });
        let event;
        try {
          event = getStripe().webhooks.constructEvent(raw, sig, secret);
        } catch {
          return new Response("Bad signature", { status: 400 });
        }
        const { handleStripeEvent } = await import("@/lib/stripe-events.server");
        await handleStripeEvent(event);
        return new Response("ok");
      },
    },
  },
});
