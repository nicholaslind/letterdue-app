import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { DeskSync } from "@/components/desk-sync";
import { StudioClientsSync } from "@/components/studio-clients-sync";
import { ProSession } from "@/components/pro-session";
import { DeskChat } from "@/components/desk-chat";
import { HeroTide } from "@/components/hero-tide";
import { hydrateLetterdue } from "@/lib/store";
import appCss from "../styles.css?url";

const APP_NAME = "Letterdue";
// Chrome/Brave on grok.me: module scripts must use crossOrigin anonymous.

export const Route = createRootRoute({
  headers: () => ({
    "Cache-Control": "no-store",
  }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, minimum-scale=1, viewport-fit=cover" },
      { title: APP_NAME },
      {
        name: "description",
        content:
          "Free invoice generator for freelancers. No account to start. Print-ready PDFs, email invoices, pay links, and a desk that shows who still owes you.",
      },
      { name: "theme-color", content: "#efeae0" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/favicon-32.png", sizes: "32x32" },
      { rel: "icon", type: "image/png", href: "/favicon-48.png", sizes: "48x48" },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Figtree:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500&display=swap",
      },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  useEffect(() => {
    hydrateLetterdue();
    document.documentElement.dataset.letterdue = "ready";
    const key = "letterdue-chunk-reload";
    const onPreloadError = (event: Event) => {
      event.preventDefault();
      try {
        if (sessionStorage.getItem(key) === "1") return;
        sessionStorage.setItem(key, "1");
      } catch {
        /* ignore */
      }
      window.location.reload();
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    const clear = window.setTimeout(() => {
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    }, 4000);
    return () => {
      window.removeEventListener("vite:preloadError", onPreloadError);
      window.clearTimeout(clear);
    };
  }, []);

  return (
    <html lang="en" className="antialiased" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="bg-paper">
        <HeroTide fixed />
        <div className="relative z-10 min-w-0 overflow-x-hidden bg-transparent pb-24 print:pb-0">
        <PreviewHostBridge />
        <AuthProvider>
          <ProSession />
          <DeskSync />
          <StudioClientsSync />
          <Outlet />
          <DeskChat />
        </AuthProvider>
        <Toaster position="top-center" toastOptions={{ className: "font-[Figtree] bg-sheet text-ink ring-1 ring-line" }} />
        </div>
        <Scripts />
      </body>
    </html>
  );
}
