import { createFileRoute, Link } from "@tanstack/react-router";
import { InvoiceEditor } from "@/components/invoice-editor";
import { useLetterdue } from "@/lib/store";

export const Route = createFileRoute("/app/invoice/$id")({ component: InvoicePage });

function InvoicePage() {
  const { id } = Route.useParams();
  const hasHydrated = useLetterdue((s) => s.hasHydrated);
  const invoice = useLetterdue((s) => s.invoices.find((row) => row.id === id));
  if (!hasHydrated) {
    return <p className="px-6 py-16 text-sm text-muted">Loading the letter…</p>;
  }
  if (!invoice) {
    return (
      <div className="px-6 py-16">
        <p className="text-muted">That letter isn’t on this desk.</p>
        <Link to="/app" className="mt-4 inline-block text-sm font-semibold text-clay underline">
          Back to the desk
        </Link>
      </div>
    );
  }
  return <InvoiceEditor invoice={invoice} />;
}