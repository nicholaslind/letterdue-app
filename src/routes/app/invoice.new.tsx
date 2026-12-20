import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { openNewInvoice } from "@/lib/start-invoice";

export const Route = createFileRoute("/app/invoice/new")({
  component: NewInvoicePage,
  head: () => ({ meta: [{ title: "New invoice | Letterdue" }] }),
});

function NewInvoicePage() {
  const navigate = useNavigate();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const invoice = openNewInvoice();
    void navigate({ to: "/app/invoice/$id", params: { id: invoice.id }, replace: true });
  }, [navigate]);
  return <p className="px-6 py-16 text-sm text-muted">Opening a new invoice…</p>;
}