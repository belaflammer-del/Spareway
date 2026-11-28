/**
 * Natürliche Suchanfrage → strukturierte Suchparameter.
 * Erst regelbasiert (kostenlos, nachvollziehbar); die KI ergänzt nur Lücken.
 */
import { canonicalBrand, identifyProduct, normalizeText } from "../knowledge/identify";
import type { Category } from "../domain/schemas";
import type { SearchSpec } from "./schemas";

const num = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));
/** „20.000“, „20k“, „20 Tsd“ → 20000 */
function money(raw: string): number {
  const m = raw.trim().match(/^(\d{1,3}(?:[.\s]\d{3})+|\d+(?:,\d+)?)\s*(k|tsd|tausend)?/i);
  if (!m) return NaN;
  const v = num(m[1].replace(/\s/g, "."));
  return m[2] ? v * 1000 : v;
}

const COLORS = ["schwarz", "weiß", "weiss", "silber", "grau", "blau", "rot", "grün", "gruen", "gelb", "braun", "beige", "gold", "titan", "orange", "lila", "rosa", "pink"];

function guessCategory(t: string): Category {
  // Eindeutige Produktbegriffe zuerst – „km“ allein (z. B. Umkreis) macht noch kein Fahrzeug
  if (/\b(playstation|ps5|ps4|xbox|nintendo|switch|konsole|controller)\b/.test(t)) return "gaming_collectibles";
  if (/\b(iphone|samsung|galaxy|pixel|ipad|macbook|laptop|notebook|smartphone|handy|kopfhörer|airpods)\b/.test(t)) return "electronics";
  if (/\b(rolex|omega|tudor|uhr|submariner|datejust|speedmaster|chronograph)\b/.test(t)) return "watches_jewelry";
  if (/\b(jacke|moncler|sneaker|schuhe|tasche|louis vuitton|gucci|hoodie|mantel|größe|groesse)\b/.test(t)) return "fashion";
  if (/\b(bmw|audi|mercedes|vw|volkswagen|opel|ford|skoda|seat|toyota|porsche|golf|touring|kombi|limousine|suv|automatik|schaltgetriebe|diesel|benziner|tdi|tsi|\d{3}d|motorrad|roller|vespa|gilera|laufleistung)\b/.test(t) || /\d\s?km\b(?! umkreis| radius)/.test(t) && !/umkreis|radius/.test(t)) return "vehicle";
  return "other";
}

export interface RuleParse {
  spec: SearchSpec;
  /** Was erkannt wurde (für die Anzeige) */
  recognized: string[];
  /** Ob für die Produktbestimmung noch etwas fehlt */
  incomplete: boolean;
}

export function parseQueryRules(text: string): RuleParse {
  const raw = text.slice(0, 400);
  const t = normalizeText(raw);
  const rec: string[] = [];
  const spec: SearchSpec = { category: guessCategory(t), condition: "any", mustHave: [], exclude: [] };

  // Preis
  const max = raw.match(/(?:max(?:imal)?\.?|bis|höchstens|unter|<)\s*(\d[\d.\s,]*(?:\s?(?:k|tsd|tausend))?)\s*(?:€|eur|euro)/i) ?? raw.match(/(\d[\d.\s,]*)\s*(?:€|eur|euro)\s*(?:max|maximal|höchstens)/i);
  if (max) {
    const v = money(max[1]);
    if (Number.isFinite(v) && v > 0) {
      spec.priceMaxEur = v;
      rec.push(`Preis bis ${v.toLocaleString("de-DE")} €`);
    }
  }
  const min = raw.match(/(?:ab|mindestens|über|>)\s*(\d[\d.\s,]*(?:\s?(?:k|tsd))?)\s*(?:€|eur|euro)/i);
  if (min) {
    const v = money(min[1]);
    if (Number.isFinite(v) && v > 0) {
      spec.priceMinEur = v;
      rec.push(`Preis ab ${v.toLocaleString("de-DE")} €`);
    }
  }
  // Baujahr
  const yr = t.match(/\b(?:ab|ab baujahr|baujahr ab|bj ab|ez ab|neuer als)\s*(19[89]\d|20[0-4]\d)\b/);
  if (yr) {
    spec.yearMin = Number(yr[1]);
    rec.push(`Baujahr ab ${yr[1]}`);
  }
  const yrMax = t.match(/\b(?:bis baujahr|baujahr bis|bj bis|älter als|aelter als)\s*(19[89]\d|20[0-4]\d)\b/);
  if (yrMax) {
    spec.yearMax = Number(yrMax[1]);
    rec.push(`Baujahr bis ${yrMax[1]}`);
  }
  // Laufleistung
  const km = raw.match(/(?:unter|max(?:imal)?\.?|bis|weniger als|<)\s*(\d[\d.\s]*(?:\s?(?:k|tsd|tausend))?)\s*km/i);
  if (km) {
    const v = money(km[1]);
    if (Number.isFinite(v)) {
      spec.mileageMaxKm = v;
      rec.push(`unter ${v.toLocaleString("de-DE")} km`);
    }
  }
  // Getriebe / Kraftstoff / Leistung
  if (/\b(automatik|automatic|dsg|steptronic|s tronic|tiptronic)\b/.test(t)) {
    spec.transmission = "automatic";
    rec.push("Automatik");
  } else if (/\b(schaltgetriebe|schalter|manuell|handschalter)\b/.test(t)) {
    spec.transmission = "manual";
    rec.push("Schaltgetriebe");
  }
  if (/\bdiesel\b|\b\d{3}d\b|\btdi\b|\bcdi\b/.test(t)) spec.fuel = "diesel";
  else if (/\b(benzin|benziner|tsi|tfsi)\b/.test(t)) spec.fuel = "petrol";
  else if (/\b(elektro|ev|elektrisch)\b/.test(t)) spec.fuel = "electric";
  else if (/\bhybrid\b/.test(t)) spec.fuel = "hybrid";
  if (spec.fuel && spec.category === "vehicle") rec.push({ diesel: "Diesel", petrol: "Benzin", electric: "Elektro", hybrid: "Hybrid" }[spec.fuel]);
  const ps = t.match(/\b(?:ab|mindestens|min)\s*(\d{2,4})\s*(ps|kw)\b/);
  if (ps) {
    spec.powerMinKw = ps[2] === "ps" ? Math.round(Number(ps[1]) * 0.7355) : Number(ps[1]);
    rec.push(`ab ${ps[1]} ${ps[2].toUpperCase()}`);
  }
  // Speicher / Akku
  const st = t.match(/\b(?:mindestens|min|ab)\s*(\d{2,4})\s?(gb|tb)\b/) ?? t.match(/\b(\d{2,4})(gb|tb)\b/);
  if (st) {
    spec.storageMinGb = st[2] === "tb" ? Number(st[1]) * 1024 : Number(st[1]);
    rec.push(`mind. ${st[1]} ${st[2].toUpperCase()}`);
  }
  const bat = t.match(/\bakku\w*\s*(?:ab|mindestens|min|über|>)?\s*(\d{2,3})\s*%/);
  if (bat) {
    spec.batteryMinPct = Number(bat[1]);
    rec.push(`Akku ab ${bat[1]} %`);
  } else if (/\b(guter|gutem|gute|top) akku\b/.test(t)) {
    spec.batteryMinPct = 85;
    rec.push("guter Akku (≥ 85 %, Annahme – anpassbar)");
  }
  // Größe / Farbe
  const size = raw.match(/\b(?:größe|groesse|gr\.?)\s*([0-9]{1,2}(?:[.,]5)?|xxs|xs|s|m|l|xl|xxl|xxxl)\b/i);
  if (size) {
    spec.size = size[1].toUpperCase();
    rec.push(`Größe ${spec.size}`);
  }
  const color = COLORS.find((c) => new RegExp(`\\b${c}`).test(t));
  if (color) {
    spec.color = color.replace("weiss", "weiß").replace("gruen", "grün");
    rec.push(`Farbe ${spec.color}`);
  }
  // Zustand
  if (/\b(neu|neuwertig|ovp|unbenutzt)\b/.test(t) && !/\bneuer als\b/.test(t)) spec.condition = /\bneuwertig\b/.test(t) ? "used" : "new";
  else if (/\b(gebraucht)\b/.test(t)) spec.condition = "used";
  // PLZ / Umkreis
  const plz = raw.match(/\b(\d{5})\b/);
  if (plz) spec.postalCode = plz[1];
  const rad = t.match(/\b(\d{1,3})\s?km (?:umkreis|radius)\b|\bumkreis (?:von )?(\d{1,3})\s?km\b/);
  if (rad) spec.radiusKm = Number(rad[1] ?? rad[2]);
  if (spec.postalCode) rec.push(`PLZ ${spec.postalCode}${spec.radiusKm ? ` + ${spec.radiusKm} km` : ""}`);
  // Ausschlüsse
  for (const m of raw.matchAll(/\bohne\s+([\p{L}\d-]{3,30})/giu)) spec.exclude.push(m[1].toLowerCase());
  for (const m of raw.matchAll(/\bkein(?:e|en)?\s+([\p{L}\d-]{3,30})/giu)) spec.exclude.push(m[1].toLowerCase());
  if (spec.exclude.length) rec.push(`ohne ${spec.exclude.join(", ")}`);

  // Produkt (Marke/Modell/Variante) über die Produkterkennung der Wissensdatenbank
  const { brand } = canonicalBrand(undefined, raw);
  const id = identifyProduct({ category: spec.category, brand, title: raw });
  if (brand) spec.brand = brand;
  if (id.family && id.family !== raw.trim().slice(0, 80)) spec.model = id.family;
  const variantBits = [id.modelCode, id.generation, id.bodyStyle, id.edition, id.reference].filter(Boolean);
  if (variantBits.length) spec.variant = variantBits.join(" ");
  if (spec.brand) rec.unshift([spec.brand, spec.model, spec.variant].filter(Boolean).join(" "));

  // Rest als Suchbegriffe (ohne bereits erkannte Zahlen/Wörter)
  const rest = t
    .replace(/\b(ab|bis|max(imal)?|mindestens|unter|über|höchstens|mit|und|oder|in|im|der|die|das|ein|eine|einen|guter|gutem|gute|top|baujahr|bj|ez|ohne|kein\w*)\b/g, " ")
    .replace(/\d[\d.,]*\s*(€|eur|euro|km|gb|tb|ps|kw|%)?/g, " ")
    .replace(/[€%<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!spec.brand && rest) spec.keywords = rest.slice(0, 120);
  return { spec, recognized: rec.filter(Boolean), incomplete: !spec.brand && !spec.keywords };
}

/** Suchbegriff für Plattformen aus der Spezifikation. */
export function searchTerms(s: SearchSpec): string {
  const parts = [s.brand, s.model, s.variant, s.storageMinGb && s.category === "electronics" ? `${s.storageMinGb >= 1024 ? s.storageMinGb / 1024 + "TB" : s.storageMinGb + "GB"}` : undefined, s.size && s.category === "fashion" ? s.size : undefined, s.color, ...s.mustHave];
  const q = parts.filter(Boolean).join(" ").trim() || s.keywords || "";
  return q.replace(/\s+/g, " ").slice(0, 100);
}
