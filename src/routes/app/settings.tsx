import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LetterheadStudio } from "@/components/letterhead-studio";
import { SignaturePad } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadMyStudio } from "@/lib/billing";
import { money } from "@/lib/money";
import { readStudioFlags, rememberStudio } from "@/lib/studio-flags";
import { useLetterdue } from "@/lib/store";

export const Route = createFileRoute("/app/settings")({ component: OfficePage });

function OfficePage() {
  const settings = useLetterdue((s) => s.settings);
  const addService = useLetterdue((s) => s.addService);
  const removeService = useLetterdue((s) => s.removeService);
  const [svcName, setSvcName] = useState("");
  const [svcRate, setSvcRate] = useState("");
  const [studioOwner, setStudioOwner] = useState(() => readStudioFlags().role === "owner");

  useEffect(() => {
    void loadMyStudio()
      .then((r) => {
        rememberStudio(r.studio);
        setStudioOwner(r.studio?.role === "owner");
      })
      .catch(() => {
        rememberStudio(null);
        setStudioOwner(false);
      });
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">The office</h1>
          <p className="mt-1 text-sm text-muted">Letterheads, signatures, and the services you bill. Previews print at US Letter.</p>
        </div>
        <Link to="/app/account" className="text-sm font-semibold text-clay underline">
          {studioOwner ? "Seats, pay links, and billing" : "Pay links and billing"}
        </Link>
      </div>
      <LetterheadStudio />
      {settings.isPro ? <SignaturePad /> : null}
      {settings.isPro ? (
        <section className="mt-6 rounded-xl bg-sheet p-5 ring-1 ring-line">
          <h2 className="font-display text-2xl">Saved services</h2>
          <div className="mt-3 flex gap-2">
            <Input className="mt-0" placeholder="Description" value={svcName} onChange={(e) => setSvcName(e.target.value)} />
            <Input className="mt-0 w-28" placeholder="Rate" value={svcRate} onChange={(e) => setSvcRate(e.target.value)} />
            <Button
              size="sm"
              onClick={() => {
                if (!svcName) return;
                addService(svcName, Number(svcRate) || 0);
                setSvcName("");
                setSvcRate("");
              }}
            >
              Add
            </Button>
          </div>
          <ul className="mt-3 text-sm">
            {settings.services.map((s) => (
              <li key={s.id} className="flex justify-between gap-3 py-1">
                <span>
                  {s.description}{" "}
                  <span className="tabular-nums text-muted">{money(s.rate, settings.currency)}</span>
                </span>
                <button type="button" className="text-clay" onClick={() => removeService(s.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
