import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { GROK_PROVIDERS, authClient, authEnabled, rememberAuthSession } from "@/lib/auth/client";
import { canCreateProLogin, confirmCheckout, sendWelcome } from "@/lib/billing";
import { goToDeskWhenSignedIn } from "@/lib/login-boot";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({
    mode: z.enum(["create", "in"]).optional(),
    email: z.string().optional(),
    checkout: z.string().optional(),
    session_id: z.string().optional(),
  }),
  component: Login,
  head: () => ({
    meta: [{ title: "Pro sign in | Letterdue" }],
    scripts: [{ src: "/login-boot.js" }],
  }),
});

function Login() {
  const search = Route.useSearch();
  const creating = search.mode === "create" || Boolean(search.session_id);
  const [email, setEmail] = useState(search.email || "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (search.email) setEmail(search.email);
  }, [search.email]);

  useEffect(() => {
    const sid = search.session_id;
    if (!sid) return;
    void confirmCheckout({ data: { sessionId: sid } }).then((result) => {
      if (result.email) setEmail(result.email);
    });
  }, [search.session_id]);

  return (
    <div className="relative z-20 min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-sm px-5 py-16">
        <p className="text-xs font-medium tracking-[0.22em] text-navy uppercase">Pro account</p>
        <h1 className="mt-3 font-display text-4xl">{creating ? "Create your Pro login" : "Pro sign in"}</h1>
        <p className="mt-2 text-sm text-muted">
          {creating
            ? "Use the same email you paid with (or the one you were invited with). Then pick a password."
            : "Accounts are for Pro and Studio. The free desk never needs one."}
        </p>
        <form
          className="relative z-20 mt-8 space-y-4"
          data-login-form=""
          data-mode={creating ? "create" : "in"}
          method="post"
          action="/login"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (form.dataset.signing === "1") return;
            form.dataset.signing = "1";
            const filled = new FormData(form);
            const nextEmail = String(filled.get("email") || email).trim();
            const nextPassword = String(filled.get("password") || "");
            if (!nextEmail.includes("@") || nextPassword.length < 8) {
              toast.error("Need a real email and a password of at least 8 characters.");
              form.dataset.signing = "";
              return;
            }
            setBusy(true);
            void (async () => {
              try {
                if (creating) {
                  const gate = await canCreateProLogin({ data: { email: nextEmail } });
                  if (!gate.allowed) {
                    toast.error("That email hasn’t paid or been invited to a Studio.");
                    form.dataset.signing = "";
                    return;
                  }
                  const { data, error } = await authClient.signUp.email({
                    email: nextEmail,
                    password: nextPassword,
                    name: nextEmail.split("@")[0] || "Pro",
                  });
                  if (error) {
                    toast.error(error.message || "Couldn’t create that login.");
                    form.dataset.signing = "";
                    return;
                  }
                  rememberAuthSession(data);
                  await sendWelcome({ data: { email: nextEmail } }).catch(() => null);
                } else {
                  const { data, error } = await authClient.signIn.email({
                    email: nextEmail,
                    password: nextPassword,
                    rememberMe: true,
                  });
                  if (error) {
                    toast.error(error.message || "Couldn’t sign in.");
                    form.dataset.signing = "";
                    return;
                  }
                  rememberAuthSession(data);
                }
                try {
                  sessionStorage.setItem("letterdue-signed-in", "1");
                } catch {
                  /* ignore */
                }
                const ok = await goToDeskWhenSignedIn();
                if (!ok) {
                  toast.error("Signed in but the session didn’t stick. Try again.");
                  form.dataset.signing = "";
                }
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Couldn’t sign in.");
                form.dataset.signing = "";
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          <label className="block">
            <Label>Email</Label>
            <Input
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="block">
            <Label>Password</Label>
            <PasswordInput
              name="password"
              autoComplete={creating ? "new-password" : "current-password"}
              required
              minLength={8}
            />
          </label>
          <Button className="relative z-20 w-full" type="submit" disabled={busy}>
            {busy ? (creating ? "Creating…" : "Signing in…") : creating ? "Create login" : "Sign in"}
          </Button>
        </form>
        {authEnabled ? (
          <div className="relative z-20 mt-6 space-y-2">
            <p className="text-xs text-muted">Or use Google / X if that’s the email you paid with.</p>
            {GROK_PROVIDERS.map((p) => (
              <button
                key={p.providerId}
                type="button"
                data-oauth={p.providerId}
                className="relative z-20 w-full rounded-md px-4 py-2 text-sm ring-1 ring-line hover:bg-sheet"
              >
                Continue with {p.label}
              </button>
            ))}
          </div>
        ) : null}
        <Link
          to="/login"
          search={{ mode: creating ? "in" : "create", email: email || undefined }}
          className="relative z-20 mt-6 inline-block text-sm text-muted underline"
        >
          {creating ? "Already have a login?" : "Just paid? Create a password."}
        </Link>
        <p className="mt-6 text-sm text-muted">
          Need Pro first?{" "}
          <Link to="/pricing" className="text-navy underline">
            Pricing
          </Link>
        </p>
      </main>
      <SiteFooter />
      <script src="/login-boot.js" defer />
    </div>
  );
}
