/**
 * LOCKED with AGENTS.project.md (Chrome/Brave on published).
 * Strip modulepreload only. Never rewrite <script type="module"> — that
 * blanked the page after SSR. Safari/Chrome both need the original tag.
 */
function hostOnlyCookies(response: Response): Response {
  const cookies =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  if (!cookies.length) return response;
  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  for (const cookie of cookies) {
    const cleaned = cookie
      .split(";")
      .map((part) => part.trim())
      .filter((part) => part.length > 0 && !/^domain=/i.test(part))
      .join("; ");
    headers.append("set-cookie", cleaned);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default async function letterdueHtml(
  _event: unknown,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  const result = await next();
  if (!(result instanceof Response) || !result.body) return result;
  const type = String(result.headers.get("content-type") ?? "");
  if (!type.includes("text/html")) return result;

  const html = (await result.text()).replace(
    /<link\b[^>]*\brel=["']modulepreload["'][^>]*>/gi,
    "",
  );

  const headers = new Headers(result.headers);
  headers.set("cache-control", "no-store, no-cache, must-revalidate");
  headers.delete("content-length");
  return hostOnlyCookies(
    new Response(html, { status: result.status, statusText: result.statusText, headers }),
  );
}
