import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";
import { hostOnlyCookies } from "@/lib/host-cookies";

async function handleAuth(request: Request) {
  return hostOnlyCookies(await auth.handler(request));
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handleAuth(request),
      POST: ({ request }) => handleAuth(request),
    },
  },
});
