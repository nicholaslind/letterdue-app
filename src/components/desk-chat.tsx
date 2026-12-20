import { useRouterState } from "@tanstack/react-router";

export function DeskChat() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname === "/help") return null;
  return (
    <a
      href="/help"
      target="_blank"
      rel="noopener noreferrer"
      className="help-fab inline-flex h-12 items-center rounded-full bg-navy px-4 text-sm text-navy-fg print:hidden"
    >
      Help
    </a>
  );
}
