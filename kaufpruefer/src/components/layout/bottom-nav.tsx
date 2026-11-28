"use client";

import { motion } from "motion/react";
import { FileText, Home, ScanLine, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Start", icon: Home, match: (p: string) => p === "/" || p.startsWith("/demo") },
  { href: "/finder", label: "Finder", icon: Search, match: (p: string) => p.startsWith("/finder") },
  { href: "/check", label: "Prüfen", icon: ScanLine, match: (p: string) => p.startsWith("/check") || p.startsWith("/teilen"), primary: true },
  { href: "/dashboard/analyses", label: "Berichte", icon: FileText, match: (p: string) => p.startsWith("/dashboard/analyses") || p.startsWith("/analysis") || p.startsWith("/vergleich") },
  { href: "/dashboard", label: "Konto", icon: UserRound, match: (p: string) => p === "/dashboard" || p.startsWith("/dashboard/wallet") || p.startsWith("/dashboard/settings") || p.startsWith("/login") || p.startsWith("/register") },
];

/** Schwebende Glas-Navigation (mobil). Blendet sich bei geöffneter Tastatur aus. */
export function BottomNav() {
  const pathname = usePathname();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setKeyboard(window.innerHeight - vv.height > 140);
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);
  if (pathname.startsWith("/admin")) return null;
  return (
    <nav
      aria-label="App-Navigation"
      className={cn(
        "fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-50 mx-auto max-w-[420px] transition-[transform,opacity] duration-300 ease-[var(--ease-out)] lg:hidden",
        keyboard && "pointer-events-none translate-y-[140%] opacity-0",
      )}
    >
      <ul className="glass grid grid-cols-5 items-end rounded-[26px] border border-border-strong/70 px-1 py-1.5 shadow-[0_12px_40px_-12px_rgb(0_0_0/0.45)]">
        {ITEMS.map((it) => {
          const active = it.match(pathname);
          return (
            <li key={it.href} className="flex justify-center">
              <Link href={it.href} aria-current={active ? "page" : undefined} className="group relative flex min-h-12 w-full flex-col items-center justify-end gap-1 rounded-2xl pb-0.5 text-[10.5px] font-medium tracking-[0.01em] transition active:scale-[0.94]">
                {it.primary ? (
                  <span className={cn("-mt-6 flex size-[52px] items-center justify-center rounded-full bg-accent text-accent-fg ring-[5px] ring-background transition-transform duration-200 group-active:scale-95", "shadow-[0_8px_24px_-8px_color-mix(in_srgb,var(--accent)_55%,transparent)]")}>
                    <it.icon className="size-6" strokeWidth={2.1} />
                  </span>
                ) : (
                  <span className="relative flex h-8 w-12 items-center justify-center">
                    {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-surface-3" transition={{ type: "spring", stiffness: 520, damping: 38 }} />}
                    <it.icon className={cn("relative size-[21px] transition-colors", active ? "text-foreground" : "text-subtle")} strokeWidth={active ? 2.1 : 1.8} />
                  </span>
                )}
                <span className={cn("transition-colors", active ? "text-foreground" : "text-subtle")}>{it.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
