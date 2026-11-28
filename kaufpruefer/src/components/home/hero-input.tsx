"use client";

import { ArrowRight, ClipboardPaste, ImageUp, Link2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { extractListingLink } from "@/lib/import/share-text";
import { cn } from "@/lib/utils";

/** Zentrales Eingabemodul: Inseratslink einfügen → Kaufcheck starten. */
export function HeroInput({ className }: { className?: string }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function go(text: string) {
    const v = text.trim();
    if (!v) return setError("Füge den Link zum Inserat ein.");
    // Akzeptiert auch den kompletten Teilen-Text aus Kleinanzeigen, mobile.de, eBay …
    if (!extractListingLink(v).url) return setError("Kein Link erkannt. Tippe im Inserat auf „Teilen“ → „Kopieren“ und füge es hier ein – oder lade einen Screenshot hoch.");
    setBusy(true);
    router.push(`/check?url=${encodeURIComponent(v.slice(0, 2000))}`);
  }

  async function paste() {
    try {
      const t = await navigator.clipboard.readText();
      setValue(t);
      setError(null);
      if (extractListingLink(t).url) go(t);
    } catch {
      setError("Einfügen nicht erlaubt – halte lange ins Feld und tippe auf „Einsetzen“.");
    }
  }

  return (
    <div className={cn("w-full", className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
        className="rounded-[20px] border border-border-strong bg-surface p-1.5 transition-[border-color,box-shadow] duration-200 focus-within:border-accent/70 focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_12%,transparent)]"
      >
        <label htmlFor="hero-url" className="sr-only">Link zum Inserat</label>
        <div className="flex items-center gap-1.5 pl-3">
          <Link2 className="size-[18px] shrink-0 text-subtle" aria-hidden />
          <input
            id="hero-url"
            inputMode="url"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Link zum Inserat einfügen"
            value={value}
            aria-invalid={!!error || undefined}
            aria-describedby="hero-hint"
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            className="h-12 min-w-0 flex-1 bg-transparent px-1.5 text-foreground outline-none placeholder:text-subtle"
          />
          <button type="button" onClick={paste} className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border px-2.5 text-[13px] font-medium text-muted transition hover:text-foreground active:scale-95">
            <ClipboardPaste className="size-3.5" /> Einfügen
          </button>
        </div>
        <Button type="submit" size="lg" className="mt-1.5 w-full rounded-[14px]" loading={busy}>
          Deal analysieren <ArrowRight />
        </Button>
      </form>
      <div className="mt-2.5 flex items-start justify-between gap-3">
        <p id="hero-hint" className={cn("min-h-5 text-[13px]", error ? "text-bad" : "text-subtle")} aria-live="polite">
          {error ?? "Kein Link zur Hand?"}
        </p>
        {!error && (
          <button type="button" onClick={() => router.push("/check?mode=screenshots")} className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-muted transition hover:text-foreground">
            <ImageUp className="size-4" /> Screenshot hochladen
          </button>
        )}
      </div>
    </div>
  );
}
