import { Link } from "@tanstack/react-router";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { AuthSlot } from "@/components/auth-slot";

export function SiteHeader() {
  return (
    <header className="flex items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-8 sm:py-5">
      <Wordmark />
      <nav className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
        <Button size="sm" variant="outline" className="hidden sm:inline-flex" asChild>
          <Link to="/pricing">Pricing</Link>
        </Button>
        <Button size="sm" variant="outline" className="hidden sm:inline-flex" asChild>
          <Link to="/app/tools">Tools</Link>
        </Button>
        <AuthSlot />
        <Button size="sm" variant="outline" className="max-sm:h-8 max-sm:px-2.5 max-sm:text-xs" asChild>
          <Link to="/app">Open studio</Link>
        </Button>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-8 border-t border-line px-4 py-8 text-sm text-muted sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <Wordmark />
        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2">
          <Link to="/help" className="hover:text-ink">
            Help
          </Link>
          <Link to="/app" className="hover:text-ink">
            Free invoice
          </Link>
          <Link to="/pricing" className="hover:text-ink">
            Pricing
          </Link>
          <Link to="/login" search={{ mode: "in" }} className="hover:text-ink">
            Pro sign in
          </Link>
          <Link to="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-ink">
            Terms
          </Link>
        </nav>
        <p className="text-center sm:text-left">Free invoice generator. Data stays on this device until Pro.</p>
      </div>
    </footer>
  );
}