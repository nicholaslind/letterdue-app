import { Link } from "@tanstack/react-router";
import { UserButton } from "@/lib/auth/gates";
import { Button } from "@/components/ui/button";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export function AuthSlot() {
  const { user } = useCurrentUserState();
  if (user && !user.isDevFallback) return <UserButton />;
  return (
    <Button size="sm" variant="outline" className="max-sm:h-8 max-sm:px-2.5 max-sm:text-xs" asChild>
      <Link to="/login" search={{ mode: "in" }}>
        <span className="sm:hidden">Sign in</span>
        <span className="hidden sm:inline">Pro sign in</span>
      </Link>
    </Button>
  );
}
