/**
 * Published grok.me puts Access-Control-Allow-Origin: * and a Cloudflare
 * cookie on JS. Safari still runs the module. Chrome/Brave on phones refuse
 * it. Preview has no cookie, so Chrome works there.
 *
 * Echo the real origin (never *) and allow credentials. Missing files must
 * still be JS, not the HTML app, or Chrome reports a module failure.
 */
interface AssetEvent {
  url: URL;
  req: { method: string; headers: Headers };
}

function publicOrigin(event: AssetEvent): string {
  const host = String(
    event.req.headers.get("x-forwarded-host") || event.req.headers.get("host") || "",
  )
    .split(",")[0]
    .trim();
  if (!host) return "";
  const proto = event.req.headers.get("x-forwarded-proto") || "https";
  return `${proto}://${host}`;
}

function withChromeSafeCors(event: AssetEvent, result: Response): Response {
  const headers = new Headers(result.headers);
  headers.delete("access-control-allow-origin");
  headers.delete("Access-Control-Allow-Origin");
  headers.delete("set-cookie");
  headers.delete("Set-Cookie");
  const origin = publicOrigin(event);
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-credentials", "true");
    headers.set("vary", "Origin");
  }
  headers.set("content-disposition", "inline");
  return new Response(result.body, {
    status: result.status,
    statusText: result.statusText,
    headers,
  });
}

export default async function staleAssetMiddleware(
  event: AssetEvent,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  const result = await next();
  const path = event.url.pathname;
  if (!path.startsWith("/assets/")) return result;
  if (!(path.endsWith(".js") || path.endsWith(".mjs") || path.endsWith(".css"))) return result;
  if (!(result instanceof Response)) return result;
  const type = result.headers.get("content-type") || "";
  if (type.includes("javascript") || type.includes("ecmascript") || type.includes("text/css")) {
    return withChromeSafeCors(event, result);
  }
  if (path.endsWith(".css")) {
    return new Response("/* missing asset */", {
      status: 200,
      headers: { "content-type": "text/css; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return new Response("export {};", {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
