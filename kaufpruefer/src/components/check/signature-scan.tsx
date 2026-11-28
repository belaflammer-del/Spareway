"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ShowcaseImage } from "@/components/home/showcase-image";
import type { Category } from "@/lib/domain/schemas";
import type { ProgressPhase } from "@/lib/pipeline/progress";
import { showcaseFor } from "@/lib/showcase/assets";
import { cn } from "@/lib/utils";

const INITIAL: ProgressPhase[] = [
  { id: "capture", label: "Angebot wird erfasst", status: "running" },
  { id: "identify", label: "Produkt wird identifiziert", status: "pending" },
  { id: "market", label: "Marktdaten werden ausgewertet", status: "pending" },
  { id: "product", label: "Produktschwachstellen werden geprüft", status: "pending" },
  { id: "risk", label: "Risikofaktoren werden untersucht", status: "pending" },
  { id: "result", label: "Kaufempfehlung wird erstellt", status: "pending" },
];

/** Dünner Fortschrittsring – zeigt nur tatsächlich abgeschlossene Phasen. */
export function ProgressRing({ value, size = 64, stroke = 2, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke * 2) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-strong)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.max(0, Math.min(1, value))) }} transition={{ type: "spring", stiffness: 60, damping: 18 }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

/**
 * DEAL-NIVO Signature Scan: Produkt im Mittelpunkt, feine Scan-Ecken und
 * -Linie, Fortschritt ausschließlich aus dem echten Pipeline-Status.
 */
export function SignatureScan({ requestId, imageRef, category, status }: { requestId: string; imageRef?: string; category: Category; status?: string | null }) {
  const [phases, setPhases] = useState<ProgressPhase[]>(INITIAL);
  const reduce = useReducedMotion();
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/analyses/progress?requestId=${requestId}`, { cache: "no-store" });
        if (r.ok) {
          const j = (await r.json()) as { state: string; phases: ProgressPhase[] };
          if (j.state !== "unknown" && !stop) setPhases(j.phases);
        }
      } catch {
        /* nächster Versuch */
      }
      if (!stop) setTimeout(tick, 700);
    };
    const t = setTimeout(tick, 400);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [requestId]);

  const done = phases.filter((p) => p.status === "done" || p.status === "limited").length;
  const current = phases.find((p) => p.status === "running") ?? phases.find((p) => p.status === "pending");
  const asset = showcaseFor(category);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[65] flex flex-col overflow-y-auto bg-background" role="status" aria-live="polite" aria-label="Analyse läuft">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(38rem_26rem_at_50%_32%,color-mix(in_srgb,var(--accent)_6%,transparent),transparent_70%)]" />
      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1.5rem)]">
        {/* Produkt-Bühne */}
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="relative mx-auto aspect-square w-full max-w-[300px]">
          <div className="absolute inset-[10%] overflow-hidden rounded-2xl">
            {imageRef ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/uploads/${imageRef}`} alt="Produktbild aus dem Inserat" className="size-full object-cover opacity-90" />
            ) : (
              <ShowcaseImage asset={asset} priority sizes="300px" />
            )}
            <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_60%,color-mix(in_srgb,var(--background)_70%,transparent))]" />
          </div>
          <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-[4%] size-[92%] text-accent" fill="none" stroke="currentColor">
            {["M0 10V0h10", "M90 0h10v10", "M100 90v10H90", "M10 100H0V90"].map((d) => <path key={d} d={d} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />)}
          </svg>
          {!reduce && done < phases.length && (
            <motion.div
              aria-hidden
              className="absolute inset-x-[8%] h-px bg-[linear-gradient(90deg,transparent,var(--accent),transparent)] shadow-[0_0_14px_2px_color-mix(in_srgb,var(--accent)_40%,transparent)]"
              animate={{ top: ["12%", "88%", "12%"] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: [0.65, 0, 0.35, 1] }}
            />
          )}
        </motion.div>

        {/* Status */}
        <div className="mt-6 flex items-center gap-4">
          <ProgressRing value={done / phases.length} size={56}>
            <span className="tabular text-[13px] font-semibold">{done}/{phases.length}</span>
          </ProgressRing>
          <div className="min-w-0">
            <p className="t-label">DEAL-NIVO Analyse</p>
            <AnimatePresence mode="wait">
              <motion.p key={current?.id ?? "done"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }} className="mt-0.5 truncate text-[17px] font-semibold tracking-tight">
                {current ? `${current.label} …` : "Bericht wird geöffnet …"}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
        {status && <p className="mt-3 rounded-xl border border-border bg-surface px-3 py-2 text-[13px] text-muted">{status}</p>}

        <ol className="mt-5 space-y-2.5">
          {phases.map((p) => (
            <li key={p.id} className={cn("flex items-center gap-3 text-[13.5px] transition-colors duration-300", p.status === "pending" ? "text-subtle" : "text-foreground")}>
              <span className={cn("relative flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-300", p.status === "done" ? "border-good/40 bg-good-soft text-good" : p.status === "limited" ? "border-border-strong text-muted" : p.status === "running" ? "border-accent/70" : "border-border")}>
                <AnimatePresence mode="popLayout">
                  {p.status === "done" ? (
                    <motion.span key="d" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}><Check className="size-3" strokeWidth={3} /></motion.span>
                  ) : p.status === "limited" ? (
                    <motion.span key="l" initial={{ scale: 0 }} animate={{ scale: 1 }}><Info className="size-3" /></motion.span>
                  ) : p.status === "running" ? (
                    <motion.span key="r" className="size-1.5 rounded-full bg-accent" animate={reduce ? undefined : { opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.2, repeat: Infinity }} />
                  ) : null}
                </AnimatePresence>
              </span>
              <span className="min-w-0 flex-1">{p.label}</span>
              {p.note && <span className="shrink-0 text-[11.5px] text-subtle">{p.note}</span>}
            </li>
          ))}
        </ol>
        <p className="mt-6 text-center text-[12px] text-subtle">Bitte lass dieses Fenster geöffnet. Dein Token wird nur bei Erfolg verbraucht.</p>
      </div>
    </div>,
    document.body,
  );
}
