import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { publicSiteOrigin } from "@/lib/site";

function secretsEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function bearerToken(request: Request) {
  const header = request.headers.get("authorization") || "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

function configuredSecrets() {
  const cronSecret = process.env.CRON_SECRET?.trim() || "";
  const nudgeSecret = process.env.NUDGE_SECRET?.trim() || "";
  return { cronSecret, nudgeSecret };
}

function authorized(request: Request) {
  const { cronSecret, nudgeSecret } = configuredSecrets();
  if (!cronSecret && !nudgeSecret) return false;

  const token = bearerToken(request);
  const url = new URL(request.url);
  const queryKey = url.searchParams.get("key") || "";
  const nudgeHeader = request.headers.get("x-nudge-secret")?.trim() || "";

  if (cronSecret && token && secretsEqual(token, cronSecret)) return true;
  if (nudgeSecret) {
    if (token && secretsEqual(token, nudgeSecret)) return true;
    if (queryKey && secretsEqual(queryKey, nudgeSecret)) return true;
    if (nudgeHeader && secretsEqual(nudgeHeader, nudgeSecret)) return true;
  }
  return false;
}

export const Route = createFileRoute("/api/cron/nudges")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { cronSecret, nudgeSecret } = configuredSecrets();
        if (!cronSecret && !nudgeSecret) {
          return new Response("Cron secret is not configured", { status: 500 });
        }
        if (!authorized(request)) return new Response("nope", { status: 401 });
        const { runNudges } = await import("@/lib/nudge.server");
        const origin = publicSiteOrigin(new URL(request.url).origin);
        const result = await runNudges({ origin });
        return Response.json(result);
      },
    },
  },
});
