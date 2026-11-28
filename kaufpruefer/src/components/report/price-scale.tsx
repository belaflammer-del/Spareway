"use client";

import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";
import { formatEur, PRICE_RATING_LABELS } from "@/lib/domain/labels";
import type { MarketValuation } from "@/lib/domain/schemas";

/**
 * Preisbereich: dünne Skala von der unteren bis zur oberen Marktgrenze,
 * Median als feiner Strich, Angebotspreis als Markierung. Ohne belastbare
 * Vergleichsdaten wird KEINE Skala gezeichnet.
 */
export function PriceScale({ market }: { market: MarketValuation }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const ok = market.status === "ok" && market.range && market.offerPriceEur != null;

  if (!ok)
    return (
      <div className="rounded-xl border border-dashed border-border-strong px-3 py-3 text-[13px] text-muted">
        Kein verlässlicher Marktwert – zu wenige vergleichbare Angebote. Wir zeigen bewusst keine geschätzte Preisskala.
      </div>
    );

  const { low, median, high } = market.range!;
  const price = market.offerPriceEur!;
  // Sichtbereich: etwas Rand um die Marktspanne, Angebotspreis immer sichtbar
  const span = Math.max(1, high - low);
  const min = Math.min(low - span * 0.35, price - span * 0.1);
  const max = Math.max(high + span * 0.35, price + span * 0.1);
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  const pos = Math.max(2, Math.min(98, at(price)));
  const above = price > high;
  const below = price < low;
  const tone = market.rating === "well_above" ? "var(--bad)" : market.rating === "rather_expensive" ? "var(--warn)" : "var(--good)";

  return (
    <div ref={ref} className="select-none">
      <div className="flex items-baseline justify-between">
        <p className="text-[15px] font-semibold" style={{ color: tone }}>{PRICE_RATING_LABELS[market.rating]}</p>
        {market.deviationPct != null && (
          <p className="tabular text-[13px] text-muted">
            {market.deviationPct > 0 ? "+" : ""}
            {market.deviationPct} % zum Median
          </p>
        )}
      </div>
      <div className="relative mt-7 h-6">
        {/* Grundlinie + Marktspanne */}
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border-strong" />
        <motion.div
          className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[linear-gradient(90deg,var(--good),var(--accent)_50%,var(--warn))] opacity-80"
          style={{ left: `${at(low)}%`, width: `${at(high) - at(low)}%`, originX: 0 }}
          initial={reduce ? false : { scaleX: 0 }}
          animate={inView ? { scaleX: 1 } : {}}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-foreground/60" style={{ left: `${at(median)}%` }} aria-hidden />
        {/* Angebotspreis */}
        <motion.div
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
          initial={reduce ? false : { left: `${at(median)}%`, opacity: 0 }}
          animate={inView ? { left: `${pos}%`, opacity: 1 } : {}}
          transition={{ type: "spring", stiffness: 90, damping: 16, delay: 0.2 }}
        >
          <div className="absolute bottom-[calc(100%+6px)] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-border-strong bg-surface px-1.5 py-0.5 text-[11.5px] font-semibold tabular">{formatEur(price, { compact: true })}</div>
          <span className="block size-3 rounded-full border-2 border-background" style={{ background: tone }} />
        </motion.div>
      </div>
      <div className="mt-2 grid grid-cols-3 text-[11px] text-subtle">
        <span className="tabular">{formatEur(low, { compact: true })}<br />untere Grenze</span>
        <span className="tabular text-center">{formatEur(median, { compact: true })}<br />Median</span>
        <span className="tabular text-right">{formatEur(high, { compact: true })}<br />obere Grenze</span>
      </div>
      <p className="mt-2.5 text-[11.5px] text-subtle">
        Günstig — Fair — Teuer · Basis: {market.comparables.used} vergleichbare Angebote{above ? " · Angebot über der Spanne" : below ? " · Angebot unter der Spanne" : ""}
        {market.comparables.sources.length ? ` · ${market.comparables.sources.slice(0, 2).join(", ")}` : ""}
      </p>
    </div>
  );
}
