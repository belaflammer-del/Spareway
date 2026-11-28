import { ArrowRight, Check, FileSearch, Link2, ScanLine } from "lucide-react";
import Link from "next/link";
import { CategoryTiles } from "@/components/home/category-tiles";
import { DemoCard } from "@/components/home/demo-card";
import { FadeIn } from "@/components/home/fade-in";
import { HeroInput } from "@/components/home/hero-input";
import { ProductShowcase } from "@/components/home/product-showcase";
import { SectionHeader } from "@/components/ui/card";
import { perCheckEur } from "@/lib/config/pricing";
import { formatEur } from "@/lib/domain/labels";
import { listDemos } from "@/lib/demo";
import { getStore } from "@/lib/store";
import { getPricing } from "@/lib/wallet/service";

export const dynamic = "force-dynamic";

const TRUST = ["Schnellcheck kostenlos", "Kein Abo", "Keine App erforderlich"];
const PLATFORMS = ["Kleinanzeigen", "mobile.de", "AutoScout24", "eBay", "Vinted"];
const STEPS = [
  { icon: Link2, title: "Link einfügen", text: "Oder Screenshots des Inserats hochladen." },
  { icon: ScanLine, title: "DEAL-NIVO prüft", text: "Preis, Angaben, Risiken und – optional – den Verkäufer." },
  { icon: FileSearch, title: "Klar entscheiden", text: "Deal-Score, Begründung und nächste Schritte." },
];

export default async function HomePage() {
  const vis = (await getStore().getConfig()).demoVisibility ?? {};
  const demos = listDemos().filter((d) => vis[d.slug] !== false);
  const pricing = await getPricing();
  const single = pricing.packages.find((p) => p.tokens === 1) ?? pricing.packages[0];
  const best = [...pricing.packages].sort((a, b) => perCheckEur(a) - perCheckEur(b))[0];

  return (
    <div className="overflow-x-clip">
      {/* ── Hero ───────────────────────────────────────────── */}
      <section className="hero-glow relative">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-2 px-4 pb-6 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-10 lg:pb-16 lg:pt-12">
          <div className="relative z-10 min-w-0">
            <FadeIn>
              <p className="t-label flex items-center gap-2"><span className="size-1.5 rounded-full bg-accent" aria-hidden /> KI-Kaufcheck für Gebrauchtes</p>
              <h1 className="t-hero mt-3">
                Prüfe deinen Deal,
                <br />
                <span className="brand-highlight">bevor du kaufst.</span>
              </h1>
              <p className="mt-3 text-[15.5px] text-muted sm:text-[17px]">Der intelligente Kaufberater für Gebrauchtkäufe.</p>
            </FadeIn>
            <FadeIn delay={0.08}>
              <HeroInput className="mt-5 max-w-xl" />
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
                {TRUST.map((p) => (
                  <li key={p} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-accent" strokeWidth={2.6} /> {p}
                  </li>
                ))}
              </ul>
            </FadeIn>
          </div>
          <ProductShowcase className="-mx-4 mt-4 sm:mx-0 lg:mt-0" />
        </div>
      </section>

      {/* ── Plattformen ─────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="hairline" />
        <div className="flex flex-col items-center gap-2 py-5 md:flex-row md:justify-between">
          <p className="t-label">Funktioniert mit Inseraten von</p>
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-[14px] font-medium text-muted">
            {PLATFORMS.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
        <p className="-mt-2 pb-2 text-center text-[11px] text-subtle md:text-right">Link-Import oder Screenshot · keine offizielle Partnerschaft mit den Plattformen</p>
        <div className="hairline" />
      </section>

      {/* ── So funktioniert's ───────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <SectionHeader label="So funktioniert's" title="In drei Schritten zur Entscheidung" />
        <ol className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
          {STEPS.map((s, k) => (
            <li key={s.title} className="flex gap-3 bg-surface p-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border-strong text-accent"><s.icon className="size-[18px]" /></span>
              <div>
                <p className="text-[15px] font-medium"><span className="tabular mr-1.5 text-subtle">0{k + 1}</span>{s.title}</p>
                <p className="mt-0.5 text-[13px] text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Kategorien ──────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <SectionHeader label="Was wir prüfen" title="Sechs Kategorien, ein Maßstab" />
        <CategoryTiles />
      </section>

      {/* ── Beispielberichte ────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <SectionHeader
          label="Beispielberichte"
          title="So sieht ein Kaufcheck aus"
          action={
            <Link href="/demo" className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-muted hover:text-foreground">
              Alle <ArrowRight className="size-3.5" />
            </Link>
          }
        />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {demos.slice(0, 4).map((d) => (
            <DemoCard key={d.slug} slug={d.slug} report={d.report} />
          ))}
        </div>
        <p className="mt-2 text-[11.5px] text-subtle">Fiktive Beispieldaten – die Bewertungslogik ist echt.</p>
      </section>

      {/* ── Preis-Hinweis ───────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 pb-6 pt-10 sm:px-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="t-label">Faire Preise</p>
            <p className="mt-1 text-[17px] font-semibold tracking-tight">
              Einzelcheck <span className="tabular">{formatEur(single.priceCents / 100)}</span>
              {best.tokens > 1 && <span className="font-normal text-muted"> · im Paket ab <span className="tabular">{formatEur(perCheckEur(best))}</span></span>}
            </p>
            <p className="mt-0.5 text-[13px] text-muted">Schnellcheck kostenlos · kein Abo · Token-Pakete für mehrere Checks</p>
          </div>
          <Link href="/preise" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border-strong px-4 text-[14px] font-medium transition hover:bg-surface-2">
            Preise ansehen <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
