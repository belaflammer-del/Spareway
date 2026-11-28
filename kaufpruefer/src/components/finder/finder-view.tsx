"use client";

import { AnimatePresence, motion } from "motion/react";
import { Bell, BookmarkPlus, Bookmark, EyeOff, ExternalLink, GitCompareArrows, Search, ShieldAlert, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Alert, Spinner } from "@/components/ui/misc";
import { PRIORITIES, PRIORITY_LABELS, type Priority, type ScoredOffer, type SearchSpec } from "@/lib/finder/schemas";
import type { SearchResult, SavedSearch } from "@/lib/finder/service";
import { cn } from "@/lib/utils";

type Offer = SearchResult["offers"][number];
const EXAMPLES = [
  "BMW 330d Touring ab 2016, maximal 20.000 €, unter 150.000 km, Automatik",
  "iPhone 15 Pro mit mindestens 256 GB, gutem Akku und maximal 550 €",
  "Moncler Maya in Schwarz, Größe M, maximal 600 €",
];
const PRE = { good: { label: "Gute Vorauswahl", tone: "good" }, check: { label: "Prüfenswert", tone: "info" }, caution: { label: "Vorsicht", tone: "bad" }, insufficient: { label: "Zu wenige Daten", tone: "neutral" } } as const;
const CATS: [SearchSpec["category"], string][] = [["vehicle", "Fahrzeuge"], ["electronics", "Elektronik"], ["watches_jewelry", "Uhren & Schmuck"], ["fashion", "Mode"], ["gaming_collectibles", "Gaming"], ["other", "Sonstiges"]];

async function api<T>(url: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error?.message ?? "Fehler");
  return j as T;
}

const eur = (n?: number) => (n == null ? "Preis auf Anfrage" : n.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
const numOrU = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(/\./g, "").replace(",", ".")));

/** Aktive Filter als entfernbare Chips. */
function specChips(s: SearchSpec): { key: keyof SearchSpec; label: string }[] {
  const out: { key: keyof SearchSpec; label: string }[] = [];
  const cat = CATS.find(([k]) => k === s.category)?.[1];
  if (cat) out.push({ key: "category", label: cat });
  if (s.brand || s.model) out.push({ key: "model", label: [s.brand, s.model].filter(Boolean).join(" ") });
  if (s.variant) out.push({ key: "variant", label: s.variant });
  if (s.priceMaxEur != null) out.push({ key: "priceMaxEur", label: `bis ${eur(s.priceMaxEur)}` });
  if (s.priceMinEur != null) out.push({ key: "priceMinEur", label: `ab ${eur(s.priceMinEur)}` });
  if (s.yearMin != null) out.push({ key: "yearMin", label: `ab Bj. ${s.yearMin}` });
  if (s.mileageMaxKm != null) out.push({ key: "mileageMaxKm", label: `bis ${s.mileageMaxKm.toLocaleString("de-DE")} km` });
  if (s.transmission) out.push({ key: "transmission", label: s.transmission === "automatic" ? "Automatik" : "Schaltgetriebe" });
  if (s.storageMinGb != null) out.push({ key: "storageMinGb", label: `ab ${s.storageMinGb} GB` });
  if (s.size) out.push({ key: "size", label: `Größe ${s.size}` });
  if (s.color) out.push({ key: "color", label: s.color });
  if (s.condition !== "any") out.push({ key: "condition", label: s.condition === "new" ? "neu" : "gebraucht" });
  if (s.postalCode) out.push({ key: "postalCode", label: `PLZ ${s.postalCode}${s.radiusKm ? ` + ${s.radiusKm} km` : ""}` });
  for (const x of s.exclude) out.push({ key: "exclude", label: `ohne ${x}` });
  return out;
}

function SpecEditor({ spec, onChange }: { spec: SearchSpec; onChange: (s: SearchSpec) => void }) {
  const set = <K extends keyof SearchSpec>(k: K, v: SearchSpec[K]) => onChange({ ...spec, [k]: v });
  const n = (k: "priceMinEur" | "priceMaxEur" | "yearMin" | "mileageMaxKm" | "storageMinGb" | "radiusKm", label: string) => (
    <div className="grid gap-1">
      <Label htmlFor={k} className="text-xs">{label}</Label>
      <Input id={k} inputMode="numeric" value={spec[k] ?? ""} onChange={(e) => set(k, numOrU(e.target.value) as never)} />
    </div>
  );
  const t = (k: "brand" | "model" | "variant" | "size" | "color", label: string) => (
    <div className="grid gap-1">
      <Label htmlFor={k} className="text-xs">{label}</Label>
      <Input id={k} value={spec[k] ?? ""} onChange={(e) => set(k, (e.target.value || undefined) as never)} />
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="grid gap-1">
        <Label htmlFor="cat" className="text-xs">Kategorie</Label>
        <Select id="cat" value={spec.category} onChange={(e) => set("category", e.target.value as SearchSpec["category"])}>
          {CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
      </div>
      {t("brand", "Marke")}
      {t("model", "Modell")}
      {t("variant", "Variante")}
      {n("priceMinEur", "Preis ab (€)")}
      {n("priceMaxEur", "Preis bis (€)")}
      {spec.category === "vehicle" && n("yearMin", "Baujahr ab")}
      {spec.category === "vehicle" && n("mileageMaxKm", "km bis")}
      {spec.category === "vehicle" && (
        <div className="grid gap-1">
          <Label htmlFor="tr" className="text-xs">Getriebe</Label>
          <Select id="tr" value={spec.transmission ?? ""} onChange={(e) => set("transmission", (e.target.value || undefined) as SearchSpec["transmission"])}>
            <option value="">egal</option>
            <option value="automatic">Automatik</option>
            <option value="manual">Schaltgetriebe</option>
          </Select>
        </div>
      )}
      {spec.category === "electronics" && n("storageMinGb", "Speicher ab (GB)")}
      {spec.category === "fashion" && t("size", "Größe")}
      {t("color", "Farbe")}
      <div className="grid gap-1">
        <Label htmlFor="cond" className="text-xs">Zustand</Label>
        <Select id="cond" value={spec.condition} onChange={(e) => set("condition", e.target.value as SearchSpec["condition"])}>
          <option value="any">egal</option>
          <option value="used">gebraucht</option>
          <option value="new">neu</option>
        </Select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="plz" className="text-xs">PLZ</Label>
        <Input id="plz" inputMode="numeric" maxLength={5} value={spec.postalCode ?? ""} onChange={(e) => set("postalCode", /^\d{5}$/.test(e.target.value) ? e.target.value : undefined)} />
      </div>
      {n("radiusKm", "Umkreis (km)")}
      <div className="col-span-2 grid gap-1 sm:col-span-3">
        <Label htmlFor="ex" className="text-xs">Ausschließen (Komma-getrennt)</Label>
        <Input id="ex" value={spec.exclude.join(", ")} onChange={(e) => set("exclude", e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 10))} placeholder="z. B. defekt, unfall" />
      </div>
    </div>
  );
}

function OfferCard({ o, cost, selected, onToggleCompare, onMark }: { o: Offer; cost: number; selected: boolean; onToggleCompare: () => void; onMark: (m: "saved" | "hidden", on: boolean) => void }) {
  const pre = PRE[o.preLabel];
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className={cn("overflow-hidden rounded-2xl border bg-surface", selected ? "border-accent" : "border-border")}>
      <div className="flex gap-3 p-3">
        <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {o.imageUrl ? <img src={o.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : <div className="flex size-full items-center justify-center text-[10px] text-muted">kein Bild</div>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold">{o.title}</p>
          <p className="mt-0.5 text-lg font-bold tabular">{eur(o.priceEur)}</p>
          <p className="text-xs text-muted">
            {o.platform}
            {o.location ? ` · ${o.location}` : ""}
            {o.condition ? ` · ${o.condition}` : ""}
            {Object.entries(o.attributes).map(([k, v]) => ` · ${k}: ${v}`).join("")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3">
        <Badge tone={o.match >= 75 ? "good" : o.match >= 50 ? "info" : "neutral"}>{o.match} % passend</Badge>
        <Badge tone={pre.tone}>{pre.label}{o.pre != null ? ` · ${o.pre}` : ""}</Badge>
        {o.analysisId && <Badge tone="accent">bereits geprüft</Badge>}
      </div>
      <div className="space-y-1 px-3 pt-2 text-xs text-muted">
        {o.reasons.slice(0, 3).map((r) => <p key={r}>· {r}</p>)}
        {o.unknown.length > 0 && <p>· nicht angegeben: {o.unknown.slice(0, 3).join(", ")}</p>}
        {o.flags.map((f) => (
          <p key={f} className="flex items-center gap-1 text-bad"><ShieldAlert className="size-3.5" /> {f}</p>
        ))}
        <p className="text-[11px]">Erfasst {new Date(o.fetchedAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}{o.listedAt ? ` · eingestellt ${new Date(o.listedAt).toLocaleDateString("de-DE")}` : ""} · Vorbewertung, kein Kaufcheck</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border p-3 sm:grid-cols-4">
        <Button asChild size="sm" variant="outline">
          <a href={o.url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink /> Öffnen</a>
        </Button>
        {o.analysisId ? (
          <Button asChild size="sm">
            <Link href={`/analysis/${o.analysisId}`}>Bericht öffnen</Link>
          </Button>
        ) : (
          <Button asChild size="sm" title={`Vollständiger Kaufcheck: ${cost} Token`}>
            <Link href={`/check?url=${encodeURIComponent(o.url)}`}>Prüfen · {cost} Token</Link>
          </Button>
        )}
        <Button size="sm" variant={o.saved ? "subtle" : "ghost"} onClick={() => onMark("saved", !o.saved)}>{o.saved ? <Bookmark /> : <BookmarkPlus />} {o.saved ? "Gemerkt" : "Merken"}</Button>
        <div className="flex gap-1">
          <Button size="sm" variant={selected ? "subtle" : "ghost"} className="flex-1" onClick={onToggleCompare} aria-pressed={selected}><GitCompareArrows /></Button>
          <Button size="sm" variant="ghost" className="flex-1" onClick={() => onMark("hidden", true)} aria-label="Ausblenden"><EyeOff /></Button>
        </div>
      </div>
    </motion.li>
  );
}

function Compare({ a, b, onClose }: { a: Offer; b: Offer; onClose: () => void }) {
  const rows: [string, (o: Offer) => string][] = [
    ["Preis", (o) => eur(o.priceEur)],
    ["Plattform", (o) => o.platform],
    ["Passt zur Suche", (o) => `${o.match} %`],
    ["Vorbewertung", (o) => `${PRE[o.preLabel].label}${o.pre != null ? ` (${o.pre})` : ""}`],
    ["Baujahr", (o) => (o.year ? String(o.year) : "–")],
    ["Laufleistung", (o) => (o.mileageKm ? `${o.mileageKm.toLocaleString("de-DE")} km` : "–")],
    ["Speicher", (o) => (o.storageGb ? `${o.storageGb} GB` : "–")],
    ["Standort", (o) => o.location ?? "–"],
    ["Auffälligkeiten", (o) => (o.flags.length ? o.flags.join("; ") : "keine im Titel")],
  ];
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Vergleich</h3>
        <button onClick={onClose} aria-label="Vergleich schließen"><X className="size-4" /></button>
      </div>
      <table className="mt-3 w-full table-fixed text-left text-sm">
        <tbody>
          <tr><th className="w-1/3" /><td className="pb-2 pr-2 text-xs font-semibold">{a.title}</td><td className="pb-2 text-xs font-semibold">{b.title}</td></tr>
          {rows.map(([l, f]) => (
            <tr key={l} className="border-t border-border align-top"><th className="py-1.5 pr-2 text-xs font-normal text-muted">{l}</th><td className="py-1.5 pr-2">{f(a)}</td><td className="py-1.5">{f(b)}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">Nur Angaben aus den Angebotsdaten. Für eine belastbare Entscheidung beide Angebote vollständig prüfen.</p>
    </Card>
  );
}

export function FinderView({ fullCheckCost, initialSearchId }: { fullCheckCost: number; initialSearchId?: string }) {
  const [text, setText] = useState("");
  const [spec, setSpec] = useState<SearchSpec | null>(null);
  const [recognized, setRecognized] = useState<string[]>([]);
  const [prios, setPrios] = useState<Priority[]>([]);
  const [sort, setSort] = useState<"personal" | "match" | "price" | "newest" | "pre" | "distance">("match");
  const [res, setRes] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [searches, setSearches] = useState<(SavedSearch & { autoRun: boolean })[]>([]);
  const [saveName, setSaveName] = useState("");
  const [tab, setTab] = useState<"search" | "saved" | "list">("search");
  const [editing, setEditing] = useState(false);
  const [savedOffers, setSavedOffers] = useState<{ offer: ScoredOffer; offerKey: string }[]>([]);

  const loadSearches = () => api<{ items: (SavedSearch & { autoRun: boolean })[] }>("/api/finder/searches").then((j) => setSearches(j.items)).catch(() => undefined);
  useEffect(() => {
    loadSearches();
  }, []);
  useEffect(() => {
    if (!initialSearchId || !searches.length) return;
    const s = searches.find((x) => x.id === initialSearchId);
    if (s) {
      setSpec(s.spec);
      setPrios(s.priorities);
      setText(s.queryText ?? "");
      void search(s.spec, s.priorities);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSearchId, searches.length]);

  async function understand(useAi = false) {
    if (text.trim().length < 2) return;
    setBusy("parse");
    try {
      const j = await api<{ spec: SearchSpec; recognized: string[]; aiUsed: boolean; aiNote?: string }>("/api/finder/parse", { text, useAi });
      setSpec(j.spec);
      setRecognized(j.recognized);
      setRes(null);
      if (j.aiNote) toast.message(j.aiNote);
      if (!saveName) setSaveName(text.slice(0, 60));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function search(s = spec, p = prios, srt = sort) {
    if (!s) return;
    setBusy("search");
    setCompare([]);
    try {
      setRes(await api<SearchResult>("/api/finder/search", { spec: s, priorities: p, sort: srt }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function mark(o: Offer, m: "saved" | "hidden", on: boolean) {
    try {
      await api("/api/finder/marks", { offer: { key: o.key, provider: o.provider, platform: o.platform, title: o.title, priceEur: o.priceEur, url: o.url, imageUrl: o.imageUrl, condition: o.condition, location: o.location, listedAt: o.listedAt, fetchedAt: o.fetchedAt, attributes: o.attributes }, mark: m, on });
      setRes((r) => (r ? { ...r, offers: m === "hidden" ? r.offers.filter((x) => x.key !== o.key) : r.offers.map((x) => (x.key === o.key ? { ...x, saved: on } : x)) } : r));
      if (m === "hidden") toast.message("Ausgeblendet – erscheint in dieser Suche nicht mehr.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveSearch(notify: boolean) {
    if (!spec) return;
    try {
      const j = await api<{ autoRun: boolean }>("/api/finder/searches", { name: saveName || text.slice(0, 60) || "Meine Suche", queryText: text, spec, priorities: prios, notify });
      toast.success(j.autoRun ? "Suchauftrag gespeichert – wir prüfen regelmäßig auf neue Angebote." : "Suchauftrag gespeichert. Automatische Suche erst möglich, sobald eine zulässige Datenquelle aktiv ist.");
      loadSearches();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const cmp = useMemo(() => (res ? compare.map((k) => res.offers.find((o) => o.key === k)).filter((x): x is Offer => !!x) : []), [compare, res]);
  const available = res?.providers.filter((p) => p.available) ?? [];
  const unavailable = res?.providers.filter((p) => !p.available) ?? [];

  return (
    <div className="mt-6 space-y-5">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1 text-sm" role="tablist">
        {([["search", "Suche"], ["saved", `Suchaufträge${searches.length ? ` (${searches.length})` : ""}`], ["list", "Merkliste"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); if (k === "list") api<{ items: { offer: ScoredOffer; offerKey: string }[] }>("/api/finder/marks?mark=saved").then((j) => setSavedOffers(j.items)).catch(() => undefined); }} className={cn("rounded-lg px-2 py-1.5 font-medium", tab === k ? "bg-surface shadow-sm ring-1 ring-border" : "text-muted")}>
            {l}
          </button>
        ))}
      </div>

      {tab === "search" && (
        <>
          <div>
            <label htmlFor="q" className="t-section">Was möchtest du kaufen?</label>
            <div className="mt-3 rounded-[20px] border border-border-strong bg-surface p-1.5 transition-[border-color,box-shadow] duration-200 focus-within:border-accent/70 focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_12%,transparent)]">
              <Textarea id="q" rows={2} className="min-h-0 resize-none border-0 bg-transparent px-3 py-2.5 text-[16px] shadow-none focus:ring-0" value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. BMW 330d Touring bis 20.000 €, maximal 150.000 km" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); understand(); } }} />
              <div className="flex items-center justify-between gap-2 px-1.5 pb-0.5">
                <Button variant="ghost" size="sm" onClick={() => understand(true)} disabled={busy != null || text.trim().length < 2} title="KI ergänzt nur fehlende Angaben"><Sparkles /> Genauer mit KI</Button>
                <Button size="sm" className="rounded-[12px] px-4" onClick={() => understand(false)} loading={busy === "parse"} disabled={busy != null || text.trim().length < 2}><Search /> Suchen</Button>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {EXAMPLES.map((ex) => (
                <button key={ex} type="button" onClick={() => setText(ex)} className="rounded-full border border-border px-2.5 py-1 text-[12px] text-muted transition hover:border-border-strong hover:text-foreground">{ex.split(",")[0]}</button>
              ))}
            </div>
          </div>

          {spec && (
            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="t-label">Erkannte Filter</p>
                <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-foreground"><SlidersHorizontal className="size-3.5" /> Bearbeiten</button>
              </div>
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {specChips(spec).map((c, k) => (
                  <li key={`${c.key}-${k}`} className="flex items-center gap-1 rounded-full border border-border-strong bg-surface-2 py-1 pl-3 pr-1 text-[13px]">
                    {c.label}
                    {c.key !== "category" && (
                      <button
                        type="button"
                        aria-label={`Filter ${c.label} entfernen`}
                        onClick={() =>
                          setSpec((s) => {
                            if (!s) return s;
                            if (c.key === "exclude") return { ...s, exclude: s.exclude.filter((x) => `ohne ${x}` !== c.label) };
                            if (c.key === "model") return { ...s, brand: undefined, model: undefined };
                            if (c.key === "condition") return { ...s, condition: "any" };
                            return { ...s, [c.key]: undefined };
                          })
                        }
                        className="flex size-5 items-center justify-center rounded-full text-subtle transition hover:bg-surface-3 hover:text-foreground"
                      >
                        <X className="size-3" />
                      </button>
                    )}
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => setEditing(true)} className="rounded-full border border-dashed border-border-strong px-3 py-1 text-[13px] text-muted hover:text-foreground">+ Filter</button>
                </li>
              </ul>
              <BottomSheet open={editing} onClose={() => setEditing(false)} title="Filter bearbeiten">
                <SpecEditor spec={spec} onChange={setSpec} />
                <Button className="mt-5 w-full" onClick={() => setEditing(false)}>Übernehmen</Button>
              </BottomSheet>
              <p className="mt-4 text-sm font-semibold">Was ist dir wichtig?</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PRIORITIES.map((p) => {
                  const on = prios.includes(p);
                  return (
                    <button key={p} type="button" aria-pressed={on} onClick={() => setPrios((x) => (on ? x.filter((y) => y !== p) : [...x, p]))} className={cn("rounded-full px-3 py-1 text-xs ring-1", on ? "bg-accent font-semibold text-accent-fg ring-accent" : "bg-surface ring-border text-muted")}>
                      {PRIORITY_LABELS[p]}
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => { const s: typeof sort = prios.length ? "personal" : sort; setSort(s); search(spec, prios, s); }} disabled={busy != null}>{busy === "search" ? <Spinner /> : <Search />} Angebote suchen</Button>
              </div>
            </Card>
          )}

          {res && (
            <div className="space-y-4">
              {available.length === 0 && (
                <Alert tone="info" title="Noch keine Datenquelle für automatische Suche aktiv">
                  DEAL-NIVO zeigt nur echte Angebote aus zulässigen Schnittstellen. Solange keine aktiv ist, findest du unten direkte Links zur Suche auf den Plattformen.
                </Alert>
              )}
              <Card className="p-4">
                <p className="text-sm font-semibold">Quellen</p>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {[...available, ...unavailable].map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className={cn("size-2 rounded-full", p.available && !p.error ? "bg-good" : p.error ? "bg-warn" : "bg-muted/50")} />
                        {p.name}
                        {p.available && p.count != null && <span className="text-xs text-muted">{p.count} Treffer</span>}
                      </span>
                      <span className="text-xs text-muted">
                        {p.error ?? (!p.available ? p.reason : "aktiv")}
                        {p.externalUrl && (
                          <a href={p.externalUrl} target="_blank" rel="noopener noreferrer nofollow" className="ml-2 font-medium text-accent hover:underline">Auf {p.platform} suchen ↗</a>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {res.knowledge?.product && <p className="mt-3 text-xs text-muted">Wissensdatenbank: {res.knowledge.product} – {res.knowledge.hints} geprüfte Hinweise. {res.knowledge.notes.join(" ")}</p>}
              </Card>

              {res.offers.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted">{res.offers.length} Angebote{res.hiddenCount ? ` · ${res.hiddenCount} ausgeblendet` : ""}{res.medianEur ? ` · Median der Treffer ${eur(res.medianEur)} (${res.sampleSize} Preise)` : ""}</p>
                  <Select value={sort} onChange={(e) => { const s = e.target.value as typeof sort; setSort(s); search(spec, prios, s); }} className="w-auto" aria-label="Sortierung">
                    <option value="personal" disabled={!prios.length}>Nach meinen Prioritäten</option>
                    <option value="match">Beste Übereinstimmung</option>
                    <option value="price">Niedrigster Preis</option>
                    <option value="newest">Neueste Angebote</option>
                    <option value="pre">Beste Vorbewertung</option>
                    <option value="distance" disabled={!res.offers.some((o) => o.distanceKm != null)}>Entfernung{res.offers.some((o) => o.distanceKm != null) ? "" : " (nicht verfügbar)"}</option>
                  </Select>
                </div>
              )}
              {cmp.length === 2 && <Compare a={cmp[0]} b={cmp[1]} onClose={() => setCompare([])} />}
              {compare.length === 1 && <p className="text-xs text-muted">Noch ein Angebot zum Vergleichen auswählen.</p>}
              <ul className="space-y-3">
                <AnimatePresence>
                  {res.offers.map((o) => (
                    <OfferCard key={o.key} o={o} cost={fullCheckCost} selected={compare.includes(o.key)} onToggleCompare={() => setCompare((c) => (c.includes(o.key) ? c.filter((x) => x !== o.key) : [...c.slice(-1), o.key]))} onMark={(m, on) => mark(o, m, on)} />
                  ))}
                </AnimatePresence>
              </ul>
              {available.length > 0 && res.offers.length === 0 && <p className="text-sm text-muted">Keine passenden Angebote gefunden. Lockere die Filter oder speichere die Suche als Auftrag.</p>}

              <Card className="p-4">
                <p className="text-sm font-semibold">Als Suchauftrag speichern</p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Input value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Name, z. B. BMW 330d bis 20.000 €" />
                  <Button variant="outline" onClick={() => saveSearch(false)}>Speichern</Button>
                  <Button onClick={() => saveSearch(true)}><Bell /> Mit Benachrichtigung</Button>
                </div>
                <p className="mt-2 text-xs text-muted">Benachrichtigt bei neuen passenden Angeboten, Preissenkungen und besonders interessanten Treffern – nur über aktive, zulässige Datenquellen, ohne doppelte Meldungen.</p>
              </Card>
            </div>
          )}
        </>
      )}

      {tab === "saved" && (
        <Card className="p-4">
          {searches.length === 0 ? (
            <p className="text-sm text-muted">Noch keine Suchaufträge. Starte eine Suche und speichere sie.</p>
          ) : (
            <ul className="divide-y divide-border">
              {searches.map((s) => (
                <li key={s.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <button className="min-w-0 text-left" onClick={() => { setTab("search"); setSpec(s.spec); setPrios(s.priorities); setText(s.queryText ?? ""); search(s.spec, s.priorities); }}>
                      <p className="truncate font-medium">{s.name}</p>
                      <p className="text-xs text-muted">
                        {s.autoRun ? (s.lastRunAt ? `zuletzt geprüft ${new Date(s.lastRunAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · ${s.lastResultCount ?? 0} Treffer` : "wird bald erstmals geprüft") : "Automatische Suche nicht möglich – keine aktive Datenquelle"}
                      </p>
                    </button>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant={s.notify ? "subtle" : "ghost"} aria-pressed={s.notify} onClick={() => api("/api/finder/searches", { id: s.id, notify: !s.notify }, "PATCH").then(loadSearches)} aria-label="Benachrichtigung"><Bell /></Button>
                      <Button size="sm" variant="ghost" onClick={() => fetch(`/api/finder/searches?id=${encodeURIComponent(s.id)}`, { method: "DELETE" }).then(loadSearches)} aria-label="Löschen"><X /></Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "list" && (
        <Card className="p-4">
          {savedOffers.length === 0 ? (
            <p className="text-sm text-muted">Noch nichts gemerkt.</p>
          ) : (
            <ul className="divide-y divide-border">
              {savedOffers.map(({ offer: o, offerKey }) => (
                <li key={offerKey} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 truncate hover:underline">{o.title}</a>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="tabular font-semibold">{eur(o.priceEur)}</span>
                    <Button asChild size="sm" variant="outline"><Link href={`/check?url=${encodeURIComponent(o.url)}`}>Prüfen</Link></Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
