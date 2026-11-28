"use client";

import { Star, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import type { AkteViewModel } from "@/lib/akte/view-model";
import type { CommunityReport } from "@/lib/community/schemas";
import { formatEur } from "@/lib/domain/labels";
import { cn } from "@/lib/utils";

const YPN = [["yes", "Ja"], ["partly", "Teilweise"], ["no", "Nein"]] as const;

function Stars({ value, onChange, label }: { value?: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} von 5`} onClick={() => onChange(n)}>
          <Star className={cn("size-6", value != null && n <= value ? "fill-accent text-accent" : "text-muted")} />
        </button>
      ))}
    </div>
  );
}

function Choice<T extends string>({ value, onChange, options }: { value?: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div className="flex gap-1.5">
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={cn("rounded-full px-3 py-1 text-xs ring-1", value === k ? "bg-accent font-semibold text-accent-fg ring-accent" : "bg-surface text-muted ring-border")}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Freiwilliger Kaufbericht & Feedback zur Analyse (Community, Feature-Flag). */
export function CommunityCard({ vm }: { vm: AkteViewModel }) {
  const c = vm.community!;
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<CommunityReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    bought: vm.outcome ? vm.outcome.status === "bought" : true,
    paid: vm.outcome?.paidEur ? String(vm.outcome.paidEur) : "",
    condition: undefined as number | undefined,
    matched: undefined as "yes" | "partly" | "no" | undefined,
    defects: [] as string[],
    defectsNote: "",
    repairs: "",
    repairCost: "",
    confirmed: undefined as "yes" | "partly" | "no" | undefined,
    satisfaction: undefined as number | undefined,
    helpful: [] as string[],
    wrong: [] as string[],
    missed: "",
    price: undefined as "accurate" | "too_high" | "too_low" | "unsure" | undefined,
    consent: false,
    share: false,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const base = `/api/analyses/${vm.analysisId}/community`;

  useEffect(() => {
    fetch(base).then((r) => r.json()).then((j) => setMine(j.report ?? null)).catch(() => undefined);
  }, [base]);

  const num = (s: string) => {
    const n = Number(s.replace(/\./g, "").replace(",", "."));
    return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
  };

  async function submit() {
    if (!f.consent) return toast.error("Bitte stimme der Speicherung zu – oder lass das Formular einfach weg.");
    setBusy(true);
    try {
      const res = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report: { consent: true, shareCommunity: f.share, bought: f.bought, paidEur: f.bought ? num(f.paid) : undefined, conditionRating: f.condition, matchedListing: f.matched, defects: f.defects, defectsNote: f.defectsNote || undefined, repairsNeeded: f.repairs || undefined, repairCostEur: num(f.repairCost), assessmentConfirmed: f.confirmed, satisfaction: f.satisfaction },
          feedback: { helpful: f.helpful, wrong: f.wrong, missed: f.missed || undefined, priceAccuracy: f.price },
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error?.message ?? "Fehler");
      setMine(j.report);
      setOpen(false);
      toast.success("Danke! Dein Bericht wird vor einer Verwendung geprüft.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    await fetch(base, { method: "DELETE" });
    setMine(null);
    toast.success("Dein Bericht wurde gelöscht.");
  }

  const s = c.stats;
  return (
    <section id="s-community" className="scroll-mt-20 space-y-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2"><Users className="size-4" /></span>
        <h3 className="flex-1 font-semibold">Erfahrungen & Kaufbericht</h3>
        <Badge>freiwillig</Badge>
      </div>

      {s && (
        <div className="rounded-xl bg-surface-2/60 p-3 text-sm">
          <p className="font-medium">Was andere Käufer{c.productName ? ` von ${c.productName}` : ""} berichten</p>
          {s.sufficient ? (
            <ul className="mt-1 space-y-0.5 text-xs">
              {s.paid && <li>Gemeldete Kaufpreise: Median {formatEur(s.paid.median)} (mittlere Hälfte {formatEur(s.paid.p25)}–{formatEur(s.paid.p75)}, n = {s.paid.n})</li>}
              {s.commonDefects.map((d) => <li key={d.defect}>Häufig gemeldet: {d.defect} ({d.share} %)</li>)}
              {s.repairCost && <li>Gemeldete Reparaturkosten: {formatEur(s.repairCost.p25)}–{formatEur(s.repairCost.p75)} (n = {s.repairCost.n})</li>}
              {s.satisfactionAvg != null && <li>Zufriedenheit: {s.satisfactionAvg}/5</li>}
              {s.confirmedShare != null && <li>DEAL-NIVO-Einschätzung bestätigt: {s.confirmedShare} %</li>}
              <li className="text-muted">Stichprobe: {s.sampleSize} unabhängige, geprüfte Berichte · Datenqualität {s.quality === "good" ? "gut" : s.quality === "medium" ? "mittel" : "gering"} · nicht repräsentativ</li>
            </ul>
          ) : (
            <p className="mt-1 text-xs text-muted">Noch zu wenige geprüfte Berichte ({s.sampleSize} von mind. {s.minReports}) – wir zeigen bewusst keine Werte.</p>
          )}
        </div>
      )}

      {mine ? (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-muted">Dein Bericht ist gespeichert ({mine.status === "approved" ? "geprüft" : "Prüfung ausstehend"}){mine.shareCommunity ? " und wird anonymisiert ausgewertet" : ", nur privat"}.</span>
          <Button size="sm" variant="ghost" onClick={withdraw}>Löschen</Button>
        </div>
      ) : !open ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted">Hilf anderen Käufern und uns: Wie ist der Kauf gelaufen? Völlig freiwillig.</p>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Bericht abgeben</Button>
        </div>
      ) : (
        <div className="space-y-4 text-sm">
          <div className="grid gap-2">
            <Label>Gekauft?</Label>
            <Choice value={f.bought ? "yes" : "no"} onChange={(v) => set("bought", v === "yes")} options={[["yes", "Ja"], ["no", "Nein"]] as const} />
          </div>
          {f.bought && (
            <>
              <div className="grid gap-1">
                <Label htmlFor="cpaid">Tatsächlich bezahlt (€)</Label>
                <Input id="cpaid" inputMode="decimal" value={f.paid} onChange={(e) => set("paid", e.target.value)} />
              </div>
              <div className="grid gap-1">
                <Label>Tatsächlicher Zustand</Label>
                <Stars value={f.condition} onChange={(v) => set("condition", v)} label="Zustand" />
              </div>
              <div className="grid gap-1">
                <Label>Entsprach das Produkt der Beschreibung?</Label>
                <Choice value={f.matched} onChange={(v) => set("matched", v)} options={YPN} />
              </div>
              <div className="grid gap-1">
                <Label>Festgestellte Mängel</Label>
                <div className="flex flex-wrap gap-1.5">
                  {c.defectOptions.map((d) => {
                    const on = f.defects.includes(d);
                    return (
                      <button key={d} type="button" aria-pressed={on} onClick={() => set("defects", on ? f.defects.filter((x) => x !== d) : [...f.defects, d])} className={cn("rounded-full px-2.5 py-1 text-xs ring-1", on ? "bg-warn-soft font-semibold ring-warn" : "bg-surface text-muted ring-border")}>
                        {d}
                      </button>
                    );
                  })}
                </div>
                <Input value={f.defectsNote} onChange={(e) => set("defectsNote", e.target.value)} placeholder="Kurz beschreiben (optional, ohne Namen/Kontaktdaten)" maxLength={300} />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="grid gap-1">
                  <Label htmlFor="crep">Anstehende Reparaturen</Label>
                  <Input id="crep" value={f.repairs} onChange={(e) => set("repairs", e.target.value)} maxLength={300} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="crc">Tatsächliche Reparaturkosten (€)</Label>
                  <Input id="crc" inputMode="decimal" value={f.repairCost} onChange={(e) => set("repairCost", e.target.value)} />
                </div>
              </div>
              <div className="grid gap-1">
                <Label>Zufriedenheit mit dem Kauf</Label>
                <Stars value={f.satisfaction} onChange={(v) => set("satisfaction", v)} label="Zufriedenheit" />
              </div>
            </>
          )}
          <div className="grid gap-1">
            <Label>Hat sich die DEAL-NIVO-Einschätzung bestätigt?</Label>
            <Choice value={f.confirmed} onChange={(v) => set("confirmed", v)} options={YPN} />
          </div>

          {c.hints.length > 0 && (
            <div className="grid gap-1.5">
              <Label>Welche Hinweise waren hilfreich bzw. unzutreffend?</Label>
              <ul className="space-y-1">
                {c.hints.map((h) => (
                  <li key={h} className="flex items-center justify-between gap-2 rounded-lg bg-surface-2/60 px-2 py-1.5 text-xs">
                    <span className="min-w-0">{h}</span>
                    <span className="flex shrink-0 gap-1">
                      <button type="button" aria-label="hilfreich" aria-pressed={f.helpful.includes(h)} onClick={() => setF((x) => ({ ...x, helpful: x.helpful.includes(h) ? x.helpful.filter((y) => y !== h) : [...x.helpful, h], wrong: x.wrong.filter((y) => y !== h) }))}>
                        <ThumbsUp className={cn("size-4", f.helpful.includes(h) ? "text-good" : "text-muted")} />
                      </button>
                      <button type="button" aria-label="unzutreffend" aria-pressed={f.wrong.includes(h)} onClick={() => setF((x) => ({ ...x, wrong: x.wrong.includes(h) ? x.wrong.filter((y) => y !== h) : [...x.wrong, h], helpful: x.helpful.filter((y) => y !== h) }))}>
                        <ThumbsDown className={cn("size-4", f.wrong.includes(h) ? "text-bad" : "text-muted")} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-1">
            <Label htmlFor="cmiss">Welche Mängel hat DEAL-NIVO nicht erkannt?</Label>
            <Textarea id="cmiss" rows={2} value={f.missed} onChange={(e) => set("missed", e.target.value)} maxLength={500} />
          </div>
          <div className="grid gap-1">
            <Label>Wie zuverlässig war die Preisbewertung?</Label>
            <Choice value={f.price} onChange={(v) => set("price", v)} options={[["accurate", "Passte"], ["too_high", "Zu hoch"], ["too_low", "Zu niedrig"], ["unsure", "Weiß nicht"]] as const} />
          </div>

          <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
            <label className="flex gap-2">
              <input type="checkbox" checked={f.consent} onChange={(e) => set("consent", e.target.checked)} className="mt-0.5" />
              <span>Ich bin einverstanden, dass DEAL-NIVO diese freiwilligen Angaben zu meinem Kauf speichert, um die Analysequalität zu verbessern. Keine Angaben zum Verkäufer. Widerruf und Löschung jederzeit hier oder unter Konto & Datenschutz.</span>
            </label>
            <label className="flex gap-2">
              <input type="checkbox" checked={f.share} onChange={(e) => set("share", e.target.checked)} className="mt-0.5" />
              <span>Zusätzlich: Meine Angaben dürfen anonymisiert und nur zusammengefasst (ab einer Mindestanzahl von Berichten) in Community-Statistiken für andere Nutzer einfließen.</span>
            </label>
            <p className="text-muted">Berichte werden vor einer Verwendung geprüft. Ohne Teilnahme entstehen dir keinerlei Nachteile. Text: rechtlich prüfen lassen.</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={submit} disabled={busy || !f.consent}>Absenden</Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>Abbrechen</Button>
          </div>
        </div>
      )}
    </section>
  );
}
