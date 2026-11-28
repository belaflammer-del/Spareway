"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const MAIN_NAV = [
  { href: "/check", label: "Prüfen", match: (p: string) => p.startsWith("/check") },
  { href: "/finder", label: "Deal Finder", match: (p: string) => p.startsWith("/finder") },
  { href: "/demo", label: "Beispiele", match: (p: string) => p.startsWith("/demo") },
  { href: "/vergleich", label: "Vergleichen", match: (p: string) => p.startsWith("/vergleich") },
  { href: "/preise", label: "Preise", match: (p: string) => p.startsWith("/preise") },
];

/** Desktop-Navigation mit gleitendem Aktiv-Indikator. */
export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav className="ml-6 hidden items-center gap-0.5 lg:flex" aria-label="Hauptnavigation">
      {MAIN_NAV.map((n) => {
        const active = n.match(pathname);
        return (
          <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cn("relative rounded-full px-3.5 py-1.5 text-[13.5px] transition-colors", active ? "text-foreground" : "text-muted hover:text-foreground")}>
            {active && <motion.span layoutId="desk-nav" className="absolute inset-0 rounded-full bg-surface-2 ring-1 ring-border" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <span className="relative">{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
