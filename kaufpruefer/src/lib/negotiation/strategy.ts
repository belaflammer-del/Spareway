/**
 * Verhandlungsstrategie – ausschließlich aus vorhandenen Berichtsdaten.
 * Zahlen entstehen nur aus Marktdaten, dokumentierten Kosten/Befunden oder als
 * ausdrücklich gekennzeichnete Annahme. Keine erfundenen Mängel oder Vergleichsangebote.
 */
import type { ChatCheckData, CostAnalysisData, InspectionData, SnapshotData } from "../akte/schemas";
import { formatEur } from "../domain/labels";
import type { AnalysisReport, Recommendation } from "../domain/schemas";
import type { Arg, Strategy } from "./schemas";

export const round50 = (x: number) => Math.round(x / 50) * 50;
const roundNice = (x: number) => (x >= 2000 ? round50(x) : x >= 300 ? Math.round(x / 10) * 10 : Math.round(x));

export interface StrategyInput {
  report: AnalysisReport;
  costs?: CostAnalysisData | null;
  inspection?: InspectionData | null;
  chats?: ChatCheckData[];
  snapshots?: SnapshotData[];
  recommendation?: Recommendation;
  ceilingEur?: number;
}

export function buildStrategy(x: StrategyInput): Strategy {
  const r = x.report;
  const l = r.listing;
  const args: Arg[] = [];
  const assumptions: string[] = [];
  const questions: string[] = [];
  const safety: string[] = [];
  let id = 0;
  const add = (a: Omit<Arg, "id">) => args.push({ ...a, id: `a${++id}` });

  // Aktueller Angebotspreis: jüngster erfasster Preis aus dem Preisverlauf, sonst Inserat
  const priced = (x.snapshots ?? []).filter((s) => s.priceEur != null);
  const latest = priced.at(-1);
  const asking = latest?.priceEur ?? l.priceEur;
  if (priced.length >= 2) {
    const first = priced[0].priceEur!;
    if (latest!.priceEur! < first) add({ text: `Der Preis wurde bereits von ${formatEur(first)} auf ${formatEur(latest!.priceEur)} gesenkt.`, basis: "price_history", source: "Eigener Preisverlauf (DEAL-NIVO-Beobachtung)" });
  }

  // Markt
  const m = r.market.status === "ok" && r.market.range ? { medianEur: r.market.range.median, lowEur: r.market.range.low, highEur: r.market.range.high, used: r.market.comparables.used } : undefined;
  if (m && asking != null && asking > m.medianEur * 1.02)
    add({ text: `Vergleichbare Angebote liegen zwischen ${formatEur(m.lowEur)} und ${formatEur(m.highEur)}, im Mittel bei ${formatEur(m.medianEur)}.`, basis: "market", source: `Marktvergleich mit ${m.used} Angeboten (${r.market.comparables.sources.join(", ") || "Bericht"})` });

  // Dokumentierte Kosten (nur belegt, nicht Richtwerte)
  const docLines = (x.costs?.lines ?? []).filter((c) => c.kind === "documented" && !c.amountUnknown && c.lowEur != null);
  const documentedCostsEur = docLines.reduce((s, c) => s + (c.lowEur ?? 0), 0) || undefined;
  for (const c of docLines.slice(0, 3)) add({ text: `${c.label}: laut ${c.source} ca. ${formatEur(c.lowEur)}${c.highEur && c.highEur !== c.lowEur ? `–${formatEur(c.highEur)}` : ""}.`, basis: "costs", source: c.source, amountEur: c.lowEur });
  for (const c of (x.costs?.lines ?? []).filter((c) => c.kind === "estimated" && !c.amountUnknown && c.lowEur != null).slice(0, 2))
    assumptions.push(`Richtwert (nicht belegt): ${c.label} ca. ${formatEur(c.lowEur)}–${formatEur(c.highEur)} – nur als Rückfrage nutzen.`);

  // Besichtigung: vom Nutzer festgestellte Auffälligkeiten
  for (const it of (x.inspection?.items ?? []).filter((i) => i.status === "conspicuous").slice(0, 3))
    add({ text: `Bei der Besichtigung ist aufgefallen: ${it.title}${it.note ? ` (${it.note.slice(0, 120)})` : ""}.`, basis: "inspection", source: "Eigene Besichtigung" });

  // Sichtbare Bildbefunde
  for (const f of r.product.imageFindings.filter((f) => f.evidenceLevel === "visible" && (f.severity === "medium" || f.severity === "high")).slice(0, 2))
    add({ text: `Auf den Inseratsfotos ist erkennbar: ${f.title}.`, basis: "image", source: f.claim.source.label });

  // Fehlende Nachweise
  if (l.category === "vehicle" && !l.serviceHistory) add({ text: "Es liegen keine Wartungsnachweise vor.", basis: "listing_gap", source: "Fehlende Angabe im Inserat" });
  if (l.category === "electronics" && l.batteryHealthPct != null && l.batteryHealthPct < 85) add({ text: `Der Akkuzustand liegt bei ${l.batteryHealthPct} %.`, basis: "listing_gap", source: "Angabe im Inserat" });
  if (l.category === "watches_jewelry" && !l.boxAndPapers) add({ text: "Box und Papiere sind nicht angegeben.", basis: "listing_gap", source: "Fehlende Angabe im Inserat" });

  // Geprüftes Modellwissen (nur verifizierte Einträge)
  for (const w of r.product.weaknesses.filter((w) => w.claim.verified && w.severity !== "low").slice(0, 2))
    add({ text: `Bei dieser Variante ist bekannt: ${w.title}. Ein Nachweis über die Behebung fehlt.`, basis: "knowledge", source: w.claim.source.label });

  // Chat: dokumentierte Widersprüche → Rückfragen (keine Vorwürfe)
  for (const c of (x.chats ?? []).flatMap((c) => c.contradictions.filter((k) => k.kind === "documented")).slice(0, 2)) questions.push(`Im Inserat steht „${c.listingStatement.slice(0, 80)}“, im Chat „${c.chatStatement.slice(0, 80)}“ – was stimmt?`);
  questions.push(...r.checklist.questionsForSeller.slice(0, 3));

  // Sicherheit hat Vorrang
  const rec = x.recommendation ?? r.score.recommendation;
  if (rec === "elevated_risk") safety.push("Erhöhtes Risiko: Klär zuerst die Warnsignale. Ein niedrigerer Preis macht ein unsicheres Angebot nicht sicherer.");
  if (r.risks.some((k) => k.area === "payment" && k.severity !== "info")) safety.push("Keine Vorkasse, keine Anzahlung, kein „PayPal Freunde“. Bezahlen erst bei Übergabe bzw. über einen sicheren Bezahldienst.");
  for (const s of (x.chats ?? []).flatMap((c) => c.signals.filter((g) => g.level === "high" || g.level === "warning")).slice(0, 2)) safety.push(`Aus dem Chat: ${s.title}.`);

  // ── Zahlen ───────────────────────────────────────────────
  let target: Strategy["target"];
  let opening: number | undefined;
  /** Erstangebot unter die Zielspanne nur, wenn es belegte Argumente dafür gibt */
  let anchorBelow = false;
  let basis: Strategy["basis"] = "none";
  let explanation = "";
  if (asking != null && m) {
    basis = "data";
    if (asking > m.medianEur * 1.02) {
      const hi = Math.min(asking, m.medianEur * 1.02);
      const lo = Math.max(m.lowEur, m.medianEur * 0.97);
      target = { low: roundNice(lo - (documentedCostsEur ?? 0) * 0.5), high: roundNice(hi - (documentedCostsEur ?? 0) * 0.5) };
      anchorBelow = true;
      explanation = `Zielspanne um den Median von ${m.used} Vergleichsangeboten (${formatEur(m.medianEur)})${documentedCostsEur ? `, abzüglich der Hälfte belegter Kosten (${formatEur(documentedCostsEur)})` : ""}.`;
    } else if (documentedCostsEur) {
      target = { low: roundNice(asking - documentedCostsEur), high: roundNice(asking - documentedCostsEur * 0.5) };
      explanation = `Der Preis liegt bereits im Marktbereich. Spielraum ergibt sich nur aus belegten Kosten (${formatEur(documentedCostsEur)}).`;
      anchorBelow = true;
    } else {
      explanation = `Der Preis liegt bereits im bzw. unter dem Marktbereich (Median ${formatEur(m.medianEur)}). Großer Verhandlungsspielraum ist nicht belegbar.`;
      target = { low: roundNice(asking * 0.97), high: roundNice(asking) };
      assumptions.push("Kleine Nachfrage (bis ca. 3 %) als Annahme – ohne belastbares Argument.");
    }
  } else if (asking != null && documentedCostsEur) {
    basis = "data";
    target = { low: roundNice(asking - documentedCostsEur), high: roundNice(asking - documentedCostsEur * 0.5) };
    explanation = `Ohne Marktdaten; Spielraum nur aus belegten Kosten (${formatEur(documentedCostsEur)}).`;
  } else if (asking != null) {
    basis = "assumption";
    target = { low: roundNice(asking * 0.93), high: roundNice(asking * 0.97) };
    explanation = "Keine Marktdaten und keine belegten Kosten – die Spanne ist eine grobe Annahme.";
    assumptions.push("Annahme: Bei Privatverkäufen sind 3–7 % Nachlass häufig verhandelbar. Nicht belegt – nur als Orientierung.");
  } else {
    explanation = "Kein Angebotspreis bekannt – keine Zahlen ableitbar.";
  }
  if (target) {
    target.low = Math.min(target.low, target.high);
    if (asking != null) target.high = Math.min(target.high, asking);
    opening = roundNice(target.low * (anchorBelow ? 0.98 : 1));
    if (asking != null && opening >= asking) opening = undefined;
  }
  const ceilingDefault = asking != null ? (m ? Math.min(asking, roundNice(m.highEur)) : asking) : undefined;
  return {
    askingEur: asking,
    market: m,
    documentedCostsEur,
    target,
    openingEur: opening,
    ceilingEur: x.ceilingEur ?? ceilingDefault,
    ceilingSource: x.ceilingEur != null ? "user" : "default",
    basis,
    explanation,
    assumptions,
    args,
    questions: [...new Set(questions)].slice(0, 5),
    safety,
  };
}
