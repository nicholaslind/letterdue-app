/** Bind Pro sign-in even if React never hydrates. Safe to call twice. */

import { authClient, rememberAuthSession } from "./auth/client";

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

export async function goToDeskWhenSignedIn() {
  for (let i = 0; i < 20; i++) {
    try {
      const { data } = await authClient.getSession({ fetchOptions: { cache: "no-store" } });
      rememberAuthSession(data);
      if (data?.user?.id) {
        try {
          sessionStorage.setItem("letterdue-signed-in", data.user.id);
        } catch {
          /* ignore */
        }
        window.location.assign("/app");
        return true;
      }
    } catch {
      /* cookie may need a beat */
    }
    await sleep(100);
  }
  return false;
}

export function bindLoginPage(root: ParentNode = document) {
  const form = root.querySelector<HTMLFormElement>("[data-login-form]");
  if (form && !form.dataset.bound) {
    form.dataset.bound = "1";
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (form.dataset.signing === "1") return;
      form.dataset.signing = "1";
      const filled = new FormData(form);
      const email = String(filled.get("email") || "").trim();
      const password = String(filled.get("password") || "");
      const creating = form.dataset.mode === "create";
      if (creating) {
        form.dataset.signing = "";
        return;
      }
      if (!email.includes("@")) {
        window.alert("Need a real email.");
        form.dataset.signing = "";
        return;
      }
      if (password.length < 8) {
        window.alert("Password needs at least 8 characters.");
        form.dataset.signing = "";
        return;
      }
      const btn = form.querySelector<HTMLButtonElement>("[type=submit]");
      if (btn) btn.disabled = true;
      void fetch("/api/auth/sign-in/email", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe: true }),
      })
        .then(async (res) => {
          const json = (await res.json().catch(() => ({}))) as {
            message?: string;
            token?: string;
            session?: { token?: string };
          };
          if (!res.ok) throw new Error(json.message || "Couldn’t sign in.");
          rememberAuthSession(json);
          const ok = await goToDeskWhenSignedIn();
          if (!ok) throw new Error("Signed in but the session didn’t stick. Try again.");
        })
        .catch((err: unknown) => {
          window.alert(err instanceof Error ? err.message : "Couldn’t sign in.");
          if (btn) btn.disabled = false;
          form.dataset.signing = "";
        });
    });
  }

  root.querySelectorAll<HTMLButtonElement>("[data-show-password]").forEach((eye) => {
    if (eye.dataset.bound) return;
    eye.dataset.bound = "1";
    eye.addEventListener("click", (e) => {
      e.preventDefault();
      const box = eye.closest("div");
      const input = box?.querySelector<HTMLInputElement>("input[name=password]");
      if (!input) return;
      input.type = input.type === "password" ? "text" : "password";
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-oauth]").forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const providerId = btn.dataset.oauth;
      if (!providerId) return;
      btn.disabled = true;
      void fetch("/api/auth/sign-in/oauth2", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId, callbackURL: "/app" }),
      })
        .then(async (res) => {
          const json = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
          if (json.url) {
            window.location.assign(json.url);
            return;
          }
          throw new Error(json.message || "Couldn’t open that sign-in.");
        })
        .catch((err: unknown) => {
          window.alert(err instanceof Error ? err.message : "Couldn’t open that sign-in.");
          btn.disabled = false;
        });
    });
  });
}
