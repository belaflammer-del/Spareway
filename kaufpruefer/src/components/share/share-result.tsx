"use client";

import { Download, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const FORMATS = [
  { k: "story", label: "Story 9:16", ratio: "9 / 16" },
  { k: "post", label: "Beitrag 4:5", ratio: "4 / 5" },
  { k: "square", label: "Quadrat 1:1", ratio: "1 / 1" },
] as const;

/** Ergebnis als Grafik teilen – mit Vorschau, nichts wird automatisch veröffentlicht. */
export function ShareResult({ analysisId, demoSlug, hasPhoto }: { analysisId?: string; demoSlug?: string; hasPhoto?: boolean }) {
  const [open, setOpen] = useState(false);
  const [fmt, setFmt] = useState<(typeof FORMATS)[number]["k"]>("story");
  const [photo, setPhoto] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);
  const src = `/api/share-image?${analysisId ? `analysis=${encodeURIComponent(analysisId)}` : `demo=${encodeURIComponent(demoSlug ?? "")}`}&format=${fmt}${photo ? "&photo=1" : ""}`;
  const name = `deal-nivo-${fmt}.png`;

  async function share() {
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Mein DEAL-NIVO Kaufcheck" });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("Teilen nicht möglich – bitte herunterladen.");
    }
  }

  return (
    <>
      <Button variant="outline" size="icon" className="size-11" onClick={() => setOpen(true)} aria-label="Ergebnis als Grafik teilen">
        <Share2 />
      </Button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Ergebnis teilen">
        <div className="flex gap-1 rounded-xl bg-surface-2 p-1" role="tablist">
          {FORMATS.map((f) => (
            <button key={f.k} role="tab" aria-selected={fmt === f.k} onClick={() => setFmt(f.k)} className={cn("flex-1 rounded-lg py-1.5 text-[12.5px] font-medium transition", fmt === f.k ? "bg-surface text-foreground shadow-sm ring-1 ring-border" : "text-muted")}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative mx-auto mt-4 w-full max-w-[260px] overflow-hidden rounded-2xl border border-border" style={{ aspectRatio: FORMATS.find((f) => f.k === fmt)!.ratio }}>
          {loaded !== src && <Skeleton className="absolute inset-0 rounded-none" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={src} src={src} alt="Vorschau der Ergebnisgrafik" onLoad={() => setLoaded(src)} className="relative size-full object-cover" />
        </div>
        {hasPhoto && (
          <label className="mt-4 flex items-start gap-2 text-[13px] text-muted">
            <input type="checkbox" checked={photo} onChange={(e) => setPhoto(e.target.checked)} className="mt-0.5" />
            Eigenes Inseratsfoto statt Symbolbild verwenden (prüfe vorher, dass kein Kennzeichen, keine Person und keine Adresse zu sehen ist).
          </label>
        )}
        <p className="mt-3 text-[12px] text-subtle">Enthält nur Produkt, Preis, Deal-Score und Preisbewertung – keine Verkäufer- oder Chatdaten.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="outline" asChild>
            <a href={src} download={name}><Download /> Herunterladen</a>
          </Button>
          <Button onClick={share}><Share2 /> Teilen</Button>
        </div>
      </BottomSheet>
    </>
  );
}
