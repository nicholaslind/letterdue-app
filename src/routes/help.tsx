import { createFileRoute } from "@tanstack/react-router";
import { HelpGuide } from "@/components/help-guide";

export const Route = createFileRoute("/help")({
  component: HelpPage,
  head: () => ({
    meta: [
      { title: "Help | Letterdue" },
      {
        name: "description",
        content:
          "How-tos for the Letterdue desk: invoices, PDFs, People, The office, Pro, Studio, Stripe Connect pay links, and the floor.",
      },
    ],
  }),
});

function HelpPage() {
  return <HelpGuide />;
}
