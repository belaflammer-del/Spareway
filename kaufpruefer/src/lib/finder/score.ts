/**
 * Regelbasierte Vorbewertung von Suchergebnissen – bewusst KEIN Kaufcheck.
 * Bewertet nur, was in den Angebotsdaten steht; Unbekanntes bleibt unbekannt.
 * Preisvergleiche beziehen sich ausschließlich auf die gefundenen Angebote,
 * nicht auf einen behaupteten Marktwert.
 */
import { normalizeText } from "../knowledge/identify";
import type { FinderOffer, Priority, ScoredOffer, SearchSpec } from "./schemas";

const RED_FLAGS: [RegExp, string][] = [
  [/\b(defekt|bastler|ersatzteil|for parts|ohne funktion|motorschaden|getriebeschaden|unfall|wasserschaden)\b/, "Defekt/Bastlerware laut Titel"],
  [/\b(icloud|aktivierungssperre|gesperrt|blacklist)\b/, "Hinweis auf Sperre"],
  [/\b(vorkasse|nur überweisung|western union|paypal freunde|ausland abholung)\b/, "Riskante Zahlungs-/Abholhinweise"],
  [/\b(replica|fake|nachbau|inspired|1:1)\b/, "Hinweis auf Nachbau/Fälschung"],
  [/\b(tausch|suche|ankauf)\b/, "Kein reguläres Verkaufsangebot"],
];

export function median(xs: number[]): number | undefined {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

interface Ctx {
  /** Median der Preise aller gefundenen Treffer (nur wenn ≥ 5 Preise) */
  median?: number;
  knowledgeHints?: number;
  now?: number;
}

export function scoreOffer(o: FinderOffer, spec: SearchSpec, priorities: Priority[], ctx: Ctx): ScoredOffer {
  const t = normalizeText(`${o.title} ${o.condition ?? ""}`);
  const met: string[] = [];
  const unmet: string[] = [];
  const unknown: string[] = [];
  const flags: string[] = [];
  const reasons: string[] = [];
  let w = 0;
  let got = 0;
  const crit = (label: string, weight: number, ok: boolean | undefined) => {
    w += weight;
    if (ok === true) {
      got += weight;
      met.push(label);
    } else if (ok === false) unmet.push(label);
    else {
      got += weight * 0.5;
      unknown.push(label);
    }
  };

  if (spec.priceMaxEur != null) crit(`bis ${spec.priceMaxEur.toLocaleString("de-DE")} €`, 3, o.priceEur == null ? undefined : o.priceEur <= spec.priceMaxEur);
  if (spec.priceMinEur != null) crit(`ab ${spec.priceMinEur.toLocaleString("de-DE")} €`, 1, o.priceEur == null ? undefined : o.priceEur >= spec.priceMinEur);
  if (spec.yearMin != null) crit(`Baujahr ab ${spec.yearMin}`, 2, o.year == null ? undefined : o.year >= spec.yearMin);
  if (spec.yearMax != null) crit(`Baujahr bis ${spec.yearMax}`, 1, o.year == null ? undefined : o.year <= spec.yearMax);
  if (spec.mileageMaxKm != null) crit(`unter ${spec.mileageMaxKm.toLocaleString("de-DE")} km`, 2, o.mileageKm == null ? undefined : o.mileageKm <= spec.mileageMaxKm);
  if (spec.storageMinGb != null) crit(`mind. ${spec.storageMinGb} GB`, 2, o.storageGb == null ? undefined : o.storageGb >= spec.storageMinGb);
  if (spec.powerMinKw != null) crit(`ab ${spec.powerMinKw} kW`, 1, o.powerKw == null ? undefined : o.powerKw >= spec.powerMinKw);
  if (spec.transmission) crit(spec.transmission === "automatic" ? "Automatik" : "Schaltgetriebe", 1, spec.transmission === "automatic" ? (/\b(automatik|automatic|dsg|steptronic|tronic)\b/.test(t) ? true : /\bschalt/.test(t) ? false : undefined) : /\bschalt|manuell/.test(t) ? true : /\bautomatik/.test(t) ? false : undefined);
  if (spec.model) crit(spec.model, 3, normalizeText(spec.model).split(" ").every((p) => t.includes(p)));
  if (spec.variant) crit(spec.variant, 2, normalizeText(spec.variant).split(" ").filter((p) => p.length > 1).every((p) => t.includes(p)) ? true : undefined);
  if (spec.color) crit(`Farbe ${spec.color}`, 1, t.includes(normalizeText(spec.color)) ? true : undefined);
  if (spec.size) crit(`Größe ${spec.size}`, 2, new RegExp(`\\b(gr|groesse|size)?\\s*${normalizeText(spec.size)}\\b`).test(t) ? true : undefined);
  for (const m of spec.mustHave) crit(m, 1, t.includes(normalizeText(m)));
  const match = w ? Math.round((100 * got) / w) : 50;

  // ── Vorläufige Einschätzung ────────────────────────────────
  for (const [re, label] of RED_FLAGS) if (re.test(t)) flags.push(label);
  let pre = 60;
  if (o.priceEur == null) {
    flags.push("Kein Festpreis angegeben");
    pre -= 10;
  }
  if (ctx.median && o.priceEur != null) {
    const rel = o.priceEur / ctx.median;
    if (rel < 0.6) {
      flags.push("Deutlich günstiger als die übrigen Treffer – Vorsicht");
      pre -= 15;
    } else if (rel <= 0.9) {
      pre += 12;
      reasons.push("günstiger als die meisten gefundenen Angebote");
    } else if (rel >= 1.2) {
      pre -= 8;
      reasons.push("teurer als die meisten gefundenen Angebote");
    }
  }
  pre -= flags.filter((f) => !/Festpreis|günstiger/.test(f)).length * 25;
  const known = [o.priceEur, o.year, o.mileageKm, o.storageGb, o.condition, o.imageUrl, o.location].filter((x) => x != null).length;
  pre += Math.min(10, known * 2);
  if (!o.imageUrl) pre -= 5;
  pre = Math.max(0, Math.min(100, Math.round(pre)));
  const insufficient = o.priceEur == null && known < 2;
  const preLabel: ScoredOffer["preLabel"] = insufficient ? "insufficient" : flags.some((f) => !/Festpreis/.test(f)) || pre < 45 ? "caution" : pre >= 70 ? "good" : "check";

  // ── Persönliche Prioritäten ────────────────────────────────
  let rank = match * 0.6 + (insufficient ? 30 : pre) * 0.4;
  const now = ctx.now ?? Date.now();
  for (const p of priorities) {
    if (p === "low_price" && ctx.median && o.priceEur != null) {
      const bonus = Math.max(-10, Math.min(15, (1 - o.priceEur / ctx.median) * 40));
      rank += bonus;
      if (bonus > 4) reasons.push("Priorität Preis: vergleichsweise günstig");
    }
    if (p === "low_risk") {
      rank -= flags.length * 12;
      rank += Math.min(8, known * 1.5);
      if (!flags.length) reasons.push("Priorität Risiko: keine Auffälligkeiten im Titel");
    }
    if (p === "condition") {
      if (/\b(neu|neuwertig|wie neu|top zustand|sehr gut|scheckheft|unfallfrei)\b/.test(t)) {
        rank += 10;
        reasons.push("Priorität Zustand: positive Zustandsangabe");
      }
      if (/\b(gebrauchsspuren|kratzer|delle|beschädigt)\b/.test(t)) rank -= 6;
    }
    if ((p === "reliability" || p === "resale_value" || p === "low_running_costs") && (o.year != null || o.mileageKm != null)) {
      const age = o.year != null ? new Date(now).getFullYear() - o.year : undefined;
      const b = (age != null ? Math.max(0, 10 - age) : 0) + (o.mileageKm != null ? Math.max(0, 10 - o.mileageKm / 20000) : 0);
      rank += b * 0.8;
      if (b > 6) reasons.push(`Priorität ${p === "resale_value" ? "Wiederverkauf" : p === "low_running_costs" ? "Folgekosten" : "Zuverlässigkeit"}: jünger bzw. weniger gelaufen`);
    }
    if (p === "performance" && o.powerKw != null) {
      rank += Math.min(10, o.powerKw / 30);
      reasons.push(`Priorität Leistung: ${Math.round(o.powerKw / 0.7355)} PS laut Titel`);
    }
  }
  if (met.length) reasons.unshift(`erfüllt: ${met.slice(0, 3).join(", ")}`);
  if (unmet.length) reasons.push(`nicht erfüllt: ${unmet.slice(0, 2).join(", ")}`);
  if (ctx.knowledgeHints) reasons.push(`${ctx.knowledgeHints} geprüfte Modellhinweise in der Wissensdatenbank`);

  return { ...o, match, pre: insufficient ? null : pre, preLabel, rank: Math.round(rank * 10) / 10, met, unmet, unknown, flags, reasons: [...new Set(reasons)].slice(0, 5) };
}

/** Harte Filter: Ausschlussbegriffe, deutlich über Budget, kein reguläres Angebot. */
export function passesHardFilters(o: FinderOffer, spec: SearchSpec): boolean {
  const t = normalizeText(o.title);
  if (spec.exclude.some((x) => t.includes(normalizeText(x)))) return false;
  if (spec.priceMaxEur != null && o.priceEur != null && o.priceEur > spec.priceMaxEur * 1.05) return false;
  if (spec.priceMinEur != null && o.priceEur != null && o.priceEur < spec.priceMinEur) return false;
  if (/\b(suche|ankauf)\b/.test(t)) return false;
  return true;
}

export type SortKey = "match" | "price" | "newest" | "distance" | "pre" | "personal";

export function sortOffers(xs: ScoredOffer[], sort: SortKey): ScoredOffer[] {
  const s = [...xs];
  const num = (v: number | null | undefined, fallback: number) => (v == null ? fallback : v);
  if (sort === "price") s.sort((a, b) => num(a.priceEur, Infinity) - num(b.priceEur, Infinity));
  else if (sort === "newest") s.sort((a, b) => (b.listedAt ?? "").localeCompare(a.listedAt ?? ""));
  else if (sort === "distance") s.sort((a, b) => num(a.distanceKm, Infinity) - num(b.distanceKm, Infinity));
  else if (sort === "pre") s.sort((a, b) => num(b.pre, -1) - num(a.pre, -1) || b.match - a.match);
  else if (sort === "match") s.sort((a, b) => b.match - a.match || num(b.pre, -1) - num(a.pre, -1));
  else s.sort((a, b) => b.rank - a.rank);
  return s;
}
