"use client";

import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/** Bottom Sheet (mobil) bzw. zentrierter Dialog (Desktop). Escape/Scrim schließen. */
export function BottomSheet({ open, onClose, title, children, className }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; className?: string }) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center">
          <motion.button aria-label="Schließen" className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
            className={cn("relative max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl border border-border bg-surface px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] pt-3 md:max-w-lg md:rounded-3xl md:pb-6", className)}
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border-strong md:hidden" aria-hidden />
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id={id} className="text-[17px] font-semibold tracking-tight">{title}</h2>
              <button onClick={onClose} aria-label="Schließen" className="inline-flex size-8 items-center justify-center rounded-full bg-surface-2 text-muted transition hover:text-foreground"><X className="size-4" /></button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
