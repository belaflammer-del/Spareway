import Link from "next/link";
import { cn } from "@/lib/utils";

/** Umschalter zwischen „Angebot prüfen“ und „Deal Finder“ (keine neuen Menüpunkte nötig). */
export function ModeSwitch({ active }: { active: "check" | "finder" }) {
  const item = (href: string, label: string, on: boolean) => (
    <Link href={href} aria-current={on ? "page" : undefined} className={cn("flex-1 rounded-lg px-3 py-1.5 text-center text-sm font-medium transition", on ? "bg-surface text-foreground shadow-sm ring-1 ring-border" : "text-muted hover:text-foreground")}>
      {label}
    </Link>
  );
  return (
    <nav className="mb-6 flex gap-1 rounded-xl bg-surface-2 p-1" aria-label="Modus">
      {item("/check", "Angebot prüfen", active === "check")}
      {item("/finder", "Deal finden", active === "finder")}
    </nav>
  );
}
