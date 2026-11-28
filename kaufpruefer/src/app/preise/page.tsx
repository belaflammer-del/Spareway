import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { GUARDIAN_SERVICES, INCLUDED_SERVICES, perCheckEur } from "@/lib/config/pricing";
import { getStore } from "@/lib/store";
import { formatEur } from "@/lib/domain/labels";
import { cn } from "@/lib/utils";
import { getPricing } from "@/lib/wallet/service";

export const metadata: Metadata = { title: "Preise" };
export const dynamic = "force-dynamic";

/** Preise – direkt aus der hinterlegten Konfiguration (keine Streichpreise, keine Countdowns). */
export default async function PricingPage() {
  const pricing = await getPricing();
  const cfgAll = await getStore().getConfig();
  const guardian = cfgAll.guardian;
  const watchCost = cfgAll.watch?.tokenCost ?? 1;
  const watchDays = cfgAll.watch?.periodDays ?? 60;
  const packages = [...pricing.packages].sort((a, b) => a.tokens - b.tokens);
  const bestId = packages.length > 1 ? [...packages].sort((a, b) => perCheckEur(a) - perCheckEur(b))[0].id : null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <p className="t-label">Preise</p>
      <h1 className="t-page mt-1">Transparent und ohne Abo</h1>
      <p className="mt-2 max-w-xl text-[15px] text-muted">1 Token = 1 vollständiger Kaufcheck. Gutschrift erst nach bestätigter Zahlung, automatische Rückbuchung bei fehlgeschlagenen Analysen.</p>

      <div className="mt-6 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-4 px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">Schnellcheck</p>
            <p className="text-[12.5px] text-muted">Grundinformationen und bis zu drei Risikohinweise, begrenzt pro Tag</p>
          </div>
          <p className="tabular text-[20px] font-semibold">0 €</p>
          <Button asChild size="sm" variant="outline" className="w-24"><Link href="/check">Starten</Link></Button>
        </div>
        {packages.map((p) => (
          <div key={p.id} className={cn("relative flex items-center gap-4 px-4 py-4 sm:px-5", p.id === bestId && "bg-accent-soft/40")}>
            {p.id === bestId && <span aria-hidden className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-accent" />}
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium">
                {p.tokens === 1 ? "Einzelcheck" : `${p.tokens}er-Paket`}
                {p.id === bestId && <span className="rounded-full border border-accent/40 px-1.5 py-px text-[10.5px] font-semibold text-accent">günstigster Preis pro Check</span>}
              </p>
              <p className="tabular text-[12.5px] text-muted">
                {p.tokens} {p.tokens === 1 ? "Kaufcheck" : "Kaufchecks"} · {formatEur(perCheckEur(p))} pro Check
              </p>
            </div>
            <p className="tabular text-[20px] font-semibold">{formatEur(p.priceCents / 100)}</p>
            <Button asChild size="sm" variant={p.id === bestId ? "primary" : "outline"} className="w-24"><Link href="/dashboard/wallet">Wählen</Link></Button>
          </div>
        ))}
      </div>

      <Card className="mt-5 p-5">
        <p className="t-label">In jedem Kaufcheck enthalten</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {INCLUDED_SERVICES.map((i) => (
            <li key={i} className="flex items-start gap-2 text-[14px]">
              <Check className="mt-0.5 size-4 shrink-0 text-accent" /> {i}
            </li>
          ))}
        </ul>
        <p className="mt-5 text-[12px] leading-relaxed text-subtle">
          Angebot beobachten (Preisalarm, Änderungen mit Zusammenfassung): {watchCost} Token je {watchDays} Tage, jederzeit beendbar, keine automatische Verlängerung. Alle Preise inkl. MwSt. Externe Fahrzeughistorien (per FIN) wären eine separate Zusatzleistung ({formatEur(pricing.vehicleHistoryPriceCents / 100)}), sobald ein Datenanbieter angebunden ist. Keine Streichpreise, keine automatischen Verlängerungen.
        </p>
      </Card>
      {guardian?.enabled && (
        <Card className="mt-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Guardian – dein Kaufbegleiter</p>
            <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted">In Vorbereitung · noch nicht buchbar</span>
          </div>
          <p className="mt-1 text-sm text-muted">Geplant: ca. {formatEur((guardian.priceCents ?? 1499) / 100)} pro Kaufakte, inkl. {guardian.chatChecks ?? 3} Chatprüfungen.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {GUARDIAN_SERVICES.map((i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <Check className="size-4 text-accent" /> {i}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
