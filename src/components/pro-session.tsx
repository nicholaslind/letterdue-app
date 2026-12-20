import { useEffect } from "react";
import { authClient, getBearerToken } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { loadMyPro } from "@/lib/billing";
import { useLetterdue } from "@/lib/store";

export function ProSession() {
  const { user, isPending } = useCurrentUserState();
  const patchSettings = useLetterdue((s) => s.patchSettings);

  useEffect(() => {
    const wake = () => {
      void authClient.getSession({ fetchOptions: { cache: "no-store" } }).catch(() => undefined);
    };
    wake();
    const later = window.setTimeout(wake, 400);
    const again = window.setTimeout(wake, 1600);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.clearTimeout(later);
      window.clearTimeout(again);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  useEffect(() => {
    if (isPending) return;
    if (!user || user.isDevFallback) {
      const waiting = (() => {
        try {
          return Boolean(sessionStorage.getItem("letterdue-signed-in") || getBearerToken());
        } catch {
          return false;
        }
      })();
      if (!waiting) patchSettings({ isPro: false });
      return;
    }

    let cancelled = false;

    const check = async () => {
      try {
        const result = await loadMyPro();
        if (cancelled) return;
        if (result.pro) {
          patchSettings({ isPro: true, ...(user.primaryEmail ? { email: user.primaryEmail } : {}) });
        } else {
          patchSettings({ isPro: false });
        }
      } catch {
        /* keep whatever the desk already has */
      }
    };

    void check();
    const tick = window.setInterval(() => void check(), 45_000);
    return () => {
      cancelled = true;
      window.clearInterval(tick);
    };
  }, [user, isPending, patchSettings]);

  return null;
}