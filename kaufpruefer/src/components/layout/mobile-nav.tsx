"use client";

import { ChevronRight, LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { signOutAction } from "@/lib/auth/actions";

const MORE = [
  { href: "/demo", label: "Beispielanalysen" },
  { href: "/vergleich", label: "Angebote vergleichen" },
  { href: "/button", label: "→ DEAL-NIVO-Button" },
  { href: "/preise", label: "Preise" },
  { href: "/methodik", label: "So bewerten wir" },
];

/** Menü (mobil) als Bottom Sheet – Konto, weitere Bereiche, Abmelden. */
export function MobileNav({ loggedIn, isAdmin, email }: { loggedIn: boolean; isAdmin: boolean; email?: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  const account = loggedIn
    ? [
        { href: "/dashboard", label: "Übersicht" },
        { href: "/dashboard/analyses", label: "Kaufberichte" },
        { href: "/finder", label: "Deal Finder & Suchaufträge" },
        { href: "/dashboard/wallet", label: "Token-Wallet" },
        { href: "/dashboard/settings", label: "Datenschutz & Einstellungen" },
        ...(isAdmin ? [{ href: "/admin", label: "Administration" }] : []),
      ]
    : [
        { href: "/login", label: "Anmelden" },
        { href: "/register", label: "Kostenlos registrieren" },
      ];
  const Row = ({ href, label }: { href: string; label: string }) => (
    <Link href={href} className="flex items-center justify-between rounded-xl px-3 py-3 text-[15px] transition hover:bg-surface-2">
      {label} <ChevronRight className="size-4 text-subtle" />
    </Link>
  );
  return (
    <div className="lg:hidden">
      <button type="button" onClick={() => setOpen(true)} className="inline-flex size-10 items-center justify-center rounded-full text-foreground transition hover:bg-surface-2 active:scale-95" aria-haspopup="dialog" aria-label="Menü öffnen">
        <Menu className="size-5" />
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={loggedIn ? "Konto & Menü" : "Menü"}>
        {loggedIn && email && <p className="mb-2 truncate px-3 text-xs text-subtle">Angemeldet als {email}{isAdmin ? " · Admin" : ""}</p>}
        <div className="divide-y divide-border rounded-2xl border border-border">
          <div className="p-1">{account.map((r) => <Row key={r.href} {...r} />)}</div>
          <div className="p-1">{MORE.map((r) => <Row key={r.href} {...r} />)}</div>
        </div>
        {loggedIn && (
          <form action={signOutAction} className="mt-3">
            <button className="flex w-full items-center justify-center gap-2 rounded-xl border border-border py-3 text-[15px] font-medium text-bad transition hover:bg-bad-soft">
              <LogOut className="size-4" /> Abmelden
            </button>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
