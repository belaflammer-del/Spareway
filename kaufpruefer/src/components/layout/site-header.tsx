import { Bell } from "lucide-react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { Button } from "@/components/ui/button";
import { DesktopNav } from "./desktop-nav";
import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import { ThemeToggle } from "./theme-toggle";

/** Kompakter App-Header (Safe Area berücksichtigt). */
export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="glass sticky top-0 z-40 border-b border-border/60 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:h-16">
        <Logo />
        <DesktopNav />
        <div className="ml-auto flex items-center gap-0.5">
          <ThemeToggle />
          {user && (
            <Link href="/dashboard#benachrichtigungen" aria-label="Benachrichtigungen" className="inline-flex size-10 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-foreground">
              <Bell className="size-[18px]" />
            </Link>
          )}
          {user ? (
            <Button asChild size="sm" variant="outline" className="ml-1.5 hidden lg:inline-flex">
              <Link href="/dashboard">Konto</Link>
            </Button>
          ) : (
            <div className="ml-1.5 hidden items-center gap-1.5 lg:flex">
              <Button asChild size="sm" variant="ghost">
                <Link href="/login">Anmelden</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">Kostenlos starten</Link>
              </Button>
            </div>
          )}
          <MobileNav loggedIn={!!user} isAdmin={!!user?.isAdmin} email={user?.email} />
        </div>
      </div>
    </header>
  );
}
