"use client";

import { ChevronLeft, ChevronRight, CreditCard, FileText, LayoutGrid, Search, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ICONS = { grid: LayoutGrid, file: FileText, search: Search, card: CreditCard, settings: Settings, shield: ShieldCheck } as const;
export type AccountNavItem = { href: string; label: string; icon: keyof typeof ICONS };

/** Desktop: Seitenliste. Mobil: auf Unterseiten nur ein Rücklink (die Liste steht auf der Übersicht). */
export function AccountNav({ items }: { items: AccountNavItem[] }) {
  const pathname = usePathname();
  return (
    <>
      {pathname !== "/dashboard" && (
        <Link href="/dashboard" className="-ml-1 inline-flex items-center gap-0.5 rounded-lg px-1 py-1 text-[13.5px] text-muted hover:text-foreground lg:hidden">
          <ChevronLeft className="size-4" /> Konto
        </Link>
      )}
      <nav aria-label="Konto" className="hidden flex-col gap-0.5 lg:flex">
        {items.map((n) => {
          const Icon = ICONS[n.icon];
          const active = n.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] transition-colors duration-150", active ? "bg-surface-2 text-foreground" : "text-muted hover:bg-surface-2 hover:text-foreground")}>
              <Icon className={cn("size-4 shrink-0", active && "text-accent")} />
              <span className="truncate">{n.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

/** Kontoliste (mobil, auf der Übersicht). */
export function AccountList({ items, children }: { items: AccountNavItem[]; children?: React.ReactNode }) {
  return (
    <div className="lg:hidden">
      <p className="t-label mb-2">Konto</p>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
        {items.filter((i) => i.href !== "/dashboard").map((n) => {
          const Icon = ICONS[n.icon];
          return (
            <li key={n.href}>
              <Link href={n.href} className="flex items-center gap-3 px-4 py-3.5 text-[15px] transition-colors hover:bg-surface-2">
                <Icon className="size-[18px] text-muted" />
                <span className="flex-1">{n.label}</span>
                <ChevronRight className="size-4 text-subtle" />
              </Link>
            </li>
          );
        })}
        {children}
      </ul>
    </div>
  );
}
