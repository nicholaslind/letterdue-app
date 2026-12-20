import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/app")({
  component: AppShell,
  head: () => ({ meta: [{ title: "The desk | Letterdue" }] }),
});
