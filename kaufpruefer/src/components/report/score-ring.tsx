"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect } from "react";
import { cn } from "@/lib/utils";

export type ScoreTone = "good" | "warn" | "risk" | "bad" | "neutral";

/** Statusfarbe aus dem Gesamtscore (nicht aus dem Preis allein). */
export function scoreTone(score: number | null): ScoreTone {
  if (score == null) return "neutral";
  return score >= 70 ? "good" : score >= 50 ? "warn" : score >= 35 ? "risk" : "bad";
}
const COLOR: Record<ScoreTone, string> = { good: "var(--good)", warn: "var(--warn)", risk: "var(--risk)", bad: "var(--bad)", neutral: "var(--subtle)" };

/** Score 0–100 → Anzeige 0–10 mit deutschem Komma. */
export function toTen(score: number | null): string {
  if (score == null) return "–";
  return (Math.round(score) / 10).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function verdictWord(score: number | null): string {
  if (score == null) return "Zu wenig Daten";
  if (score >= 75) return "Stark";
  if (score >= 60) return "Solide";
  if (score >= 45) return "Prüfen";
  return "Riskant";
}

function Count({ value, animateIn }: { value: number; animateIn: boolean }) {
  const mv = useMotionValue(animateIn ? 0 : value);
  const text = useTransform(mv, (v) => (Math.round(v) / 10).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  useEffect(() => {
    if (!animateIn) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration: 0.95, ease: [0.16, 1, 0.3, 1], delay: 0.1 });
    return () => c.stop();
  }, [mv, value, animateIn]);
  return <motion.span>{text}</motion.span>;
}

/**
 * Deal-Score: dünner, präziser Ring. `reveal` spielt die Ergebnis-Animation
 * (~1 s) – die Werte sind sofort im DOM, es gibt keine künstliche Wartezeit.
 */
export function DealScore({ score, label, size = 148, reveal = false, className }: { score: number | null; label?: string; size?: number; reveal?: boolean; className?: string }) {
  const reduce = useReducedMotion();
  const play = reveal && !reduce;
  const stroke = Math.max(2, size / 52);
  const r = (size - stroke * 2) / 2 - 6;
  const c = 2 * Math.PI * r;
  const tone = scoreTone(score);
  const ticks = Array.from({ length: 40 }, (_, i) => i);
  return (
    <div className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }} role="img" aria-label={`Deal-Score ${toTen(score)} von 10${label ? ` – ${label}` : ""}`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        {/* feine Skalenstriche */}
        {ticks.map((i) => {
          const a = (i / ticks.length) * Math.PI * 2;
          const r1 = size / 2 - 1;
          const r2 = size / 2 - (i % 5 === 0 ? 4.5 : 2.8);
          return <line key={i} x1={size / 2 + Math.cos(a) * r1} y1={size / 2 + Math.sin(a) * r1} x2={size / 2 + Math.cos(a) * r2} y2={size / 2 + Math.sin(a) * r2} stroke="var(--border-strong)" strokeWidth={1} />;
        })}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        {score != null && (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={COLOR[tone]}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            initial={{ strokeDashoffset: play ? c : c * (1 - score / 100) }}
            animate={{ strokeDashoffset: c * (1 - score / 100) }}
            transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="t-label !text-[9.5px]">Deal-Score</span>
        <span className="tabular mt-0.5 flex items-baseline font-semibold tracking-[-0.04em]" style={{ fontSize: size * 0.27 }}>
          {score == null ? "–" : <Count value={score} animateIn={play} />}
          {score != null && <span className="ml-0.5 text-[0.4em] font-medium tracking-normal text-subtle">/10</span>}
        </span>
        <motion.span initial={play ? { opacity: 0, y: 4 } : false} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.3 }} className="text-[12px] font-medium" style={{ color: COLOR[tone] }}>
          {score == null ? "kein Score" : verdictWord(score)}
        </motion.span>
      </div>
    </div>
  );
}

/** Kompakte Score-Marke für Listen (Ring, Zahl, Status). */
export function ScoreBox({ score, size = "lg", className }: { score: number | null; size?: "sm" | "lg"; className?: string }) {
  if (size === "lg") return <DealScore score={score} className={className} />;
  const tone = scoreTone(score);
  const s = 48;
  const r = 21;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn("relative flex size-12 shrink-0 items-center justify-center", className)} aria-label={`Deal-Score ${toTen(score)} von 10`}>
      <svg width={s} height={s} className="-rotate-90" aria-hidden>
        <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={2} />
        {score != null && <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke={COLOR[tone]} strokeWidth={2} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />}
      </svg>
      <span className="tabular absolute text-[14px] font-semibold tracking-tight">{toTen(score)}</span>
    </div>
  );
}

/** Älterer großer Ring (Vergleichsseite u. a.) – nutzt die neue Darstellung. */
export function ScoreRing({ score, size = 132, className }: { score: number | null; size?: number; stroke?: number; label?: string; className?: string }) {
  return <DealScore score={score} size={size} className={className} />;
}
