"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { SHOWCASE } from "@/lib/showcase/assets";
import { cn } from "@/lib/utils";
import { ShowcaseImage } from "./showcase-image";

const INTERVAL = 6000;

/**
 * Produktbühne: ein großes Produkt, ruhiger Wechsel (6 s), feine Scan-Ecken,
 * einmaliger Scan-Strich je Wechsel, langsames Schweben, Parallax am Desktop.
 * Pausiert außerhalb des Sichtbereichs; bei reduzierter Bewegung kein Autowechsel.
 */
export function ProductShowcase({ className }: { className?: string }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (reduce || paused || !visible) return;
    const t = setTimeout(() => {
      if (document.visibilityState === "visible") setI((x) => (x + 1) % SHOWCASE.length);
    }, INTERVAL);
    return () => clearTimeout(t);
  }, [i, reduce, paused, visible]);
  // Nur das jeweils nächste Produktbild vorladen (spart Datenvolumen)
  useEffect(() => {
    if (reduce || !visible) return;
    const id = window.setTimeout(() => {
      const n = SHOWCASE[(i + 1) % SHOWCASE.length];
      const img = new Image();
      img.src = `${n.src}-720.webp`;
    }, 2500);
    return () => clearTimeout(id);
  }, [i, reduce, visible]);

  const a = SHOWCASE[i];
  return (
    <div className={cn("relative", className)}>
      <div
        ref={ref}
        className="relative mx-auto aspect-square w-full max-w-[min(88vw,500px)] [perspective:1200px]"
        onPointerMove={(e) => {
          if (reduce || e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          setTilt({ x: ((e.clientY - r.top) / r.height - 0.5) * -5, y: ((e.clientX - r.left) / r.width - 0.5) * 7 });
        }}
        onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      >
        {/* Boden-Licht */}
        <div aria-hidden className="absolute inset-x-[12%] bottom-[14%] h-[14%] rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--accent)_16%,transparent),transparent)] blur-md" />
        {/* Scan-Ecken */}
        <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-[6%] h-[88%] w-[88%] text-accent/70" fill="none" stroke="currentColor" strokeWidth="0.35">
          {["M0 8V0h8", "M92 0h8v8", "M100 92v8h-8", "M8 100H0v-8"].map((d) => <path key={d} d={d} vectorEffect="non-scaling-stroke" strokeWidth={1.25} />)}
        </svg>
        <motion.div className="absolute inset-[8%]" animate={{ rotateX: tilt.x, rotateY: tilt.y }} transition={{ type: "spring", stiffness: 80, damping: 18 }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={a.key}
              className="absolute inset-0"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14, filter: "blur(6px)" }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: [0, -6, 0], filter: "blur(0px)" }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.03, y: -10, filter: "blur(6px)" }}
              transition={{ opacity: { duration: 0.7 }, scale: { duration: 0.9, ease: [0.16, 1, 0.3, 1] }, filter: { duration: 0.7 }, y: reduce ? undefined : { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
            >
              <ShowcaseImage asset={a} priority={i === 0} />
            </motion.div>
          </AnimatePresence>
        </motion.div>
        {/* Scan-Strich: einmal je Wechsel */}
        {!reduce && (
          <motion.div
            key={`scan-${a.key}`}
            aria-hidden
            className="pointer-events-none absolute inset-x-[8%] h-px bg-[linear-gradient(90deg,transparent,var(--accent),transparent)] opacity-0 shadow-[0_0_12px_1px_color-mix(in_srgb,var(--accent)_45%,transparent)]"
            initial={{ top: "12%", opacity: 0 }}
            animate={{ top: ["12%", "86%"], opacity: [0, 0.9, 0.9, 0] }}
            transition={{ duration: 1.8, delay: 0.35, ease: [0.65, 0, 0.35, 1] }}
          />
        )}
      </div>
      {/* Kategorie-Auswahl */}
      <div role="tablist" aria-label="Produktkategorie" className="mx-auto mt-1 flex max-w-full flex-wrap justify-center gap-1 px-2" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
        {SHOWCASE.map((s, k) => (
          <button
            key={s.key}
            role="tab"
            aria-selected={k === i}
            onClick={() => setI(k)}
            className={cn("relative shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors duration-200", k === i ? "text-foreground" : "text-subtle hover:text-muted")}
          >
            {k === i && <motion.span layoutId="showcase-tab" className="absolute inset-0 rounded-full border border-border-strong bg-surface-2" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <span className="relative">{s.label}</span>
          </button>
        ))}
      </div>
      <p className="mt-1 text-center text-[10.5px] text-subtle">Symbolbilder</p>
    </div>
  );
}
