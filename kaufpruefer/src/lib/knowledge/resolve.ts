/**
 * Zuordnung einer Produktidentität zu Katalogprodukten und -varianten sowie
 * Auswahl der zutreffenden Wissenseinträge. Rein funktional, ohne Datenbank.
 *
 * Grundregel: lieber keine Aussage als eine Aussage zur falschen Generation
 * oder Motorisierung. Semantische Ähnlichkeit ersetzt nie die exakte Zuordnung.
 */
import type { ProductIdentity } from "./identify";
import { normalizeText } from "./identify";
import type { KnEntry, KnProduct, KnVariant } from "./model";

export interface ResolveResult {
  product?: KnProduct;
  variant?: KnVariant;
  /** exact: eindeutig · inferred: aus Baujahr/Bauform abgeleitet · ambiguous: mehrere möglich · none */
  productMatch: "exact" | "inferred" | "ambiguous" | "none";
  variantMatch: "exact" | "inferred" | "ambiguous" | "none";
  /** Kandidaten bei Mehrdeutigkeit (für Rückfragen) */
  candidates: KnProduct[];
  variantCandidates: KnVariant[];
  notes: string[];
  questions: string[];
}

const n = (s?: string) => normalizeText(s ?? "");
const inRange = (y: number | undefined, from?: number, to?: number) => y == null || ((from == null || y >= from) && (to == null || y <= to));

function familyMatches(p: KnProduct, family?: string): boolean {
  if (!family) return false;
  const f = n(family);
  return n(p.family) === f || p.aliases.some((a) => n(a) === f);
}

export function resolveProduct(id: ProductIdentity, products: KnProduct[], variantsOf: (productId: string) => KnVariant[]): ResolveResult {
  const r: ResolveResult = { productMatch: "none", variantMatch: "none", candidates: [], variantCandidates: [], notes: [], questions: [] };
  const live = products.filter((p) => !p.mergedInto && p.category === id.category);
  let cands = live.filter((p) => familyMatches(p, id.family));

  if (!cands.length) {
    r.notes.push("Produkt ist in der DEAL-NIVO-Wissensdatenbank noch nicht erfasst.");
    return r;
  }

  if (id.generation) {
    // Generation bekannt → nur exakt diese Generation, niemals eine andere
    cands = cands.filter((p) => n(p.generation) === n(id.generation) || p.aliases.some((a) => n(a) === n(id.generation)));
    if (cands.length === 1) {
      r.product = cands[0];
      r.productMatch = "exact";
    } else if (!cands.length) {
      r.notes.push(`Baureihe ${id.generation} ist in der Wissensdatenbank noch nicht erfasst – keine Übernahme von Hinweisen anderer Baureihen.`);
      return r;
    }
  }

  if (!r.product) {
    if (cands.length === 1 && !cands[0].generation) {
      r.product = cands[0];
      r.productMatch = "exact";
    } else {
      let narrowed = cands;
      if (id.bodyStyle) {
        const byBody = narrowed.filter((p) => !p.bodyStyle || n(p.bodyStyle) === n(id.bodyStyle));
        if (byBody.length) narrowed = byBody;
      }
      if (id.year != null) narrowed = narrowed.filter((p) => inRange(id.year, p.productionFrom, p.productionTo));
      if (narrowed.length === 1) {
        r.product = narrowed[0];
        r.productMatch = narrowed[0].generation ? "inferred" : "exact";
        if (narrowed[0].generation)
          r.notes.push(`Baureihe ${narrowed[0].generation} aus ${[id.bodyStyle && "Bauform", id.year && "Baujahr"].filter(Boolean).join(" und ") || "den Angaben"} abgeleitet.`);
      } else if (!narrowed.length) {
        r.notes.push("Baujahr bzw. Bauform passen zu keiner erfassten Generation dieses Modells – keine generationsspezifischen Hinweise.");
        return r;
      } else {
        r.productMatch = "ambiguous";
        r.candidates = narrowed;
        const gens = [...new Set(narrowed.map((p) => p.generation).filter(Boolean))];
        r.notes.push(`Mehrere Baureihen möglich${gens.length ? ` (${gens.join(", ")})` : ""} – generationsspezifische Hinweise werden nicht angezeigt.`);
        if (gens.length > 1) r.questions.push(`Welche Baureihe ist es genau (${gens.join(" oder ")})? Steht im Fahrzeugschein bzw. in den Unterlagen.`);
        return r;
      }
    }
  }

  // ── Variante ───────────────────────────────────────────────
  const vs = variantsOf(r.product!.id);
  if (!vs.length) return r;
  let vc = vs;
  const byKey = (v: KnVariant, k?: string) => !!k && (n(v.name) === n(k) || n(v.code) === n(k) || v.aliases.some((a) => n(a) === n(k)));
  if (id.engineCode) {
    const ec = n(id.engineCode);
    vc = vc.filter((v) => n(v.code) === ec || n(v.code).startsWith(ec) || ec.startsWith(n(v.code) || "#"));
  }
  if (id.reference) vc = vc.filter((v) => byKey(v, id.reference) || !v.code);
  if (id.modelCode) vc = vc.filter((v) => byKey(v, id.modelCode) || n(v.name).includes(n(id.modelCode)));
  if (id.storageGb) vc = vc.filter((v) => v.specs.storageGb == null || Number(v.specs.storageGb) === id.storageGb);
  if (id.edition) vc = vc.filter((v) => n(v.name).includes(n(id.edition)) || v.aliases.some((a) => n(a).includes(n(id.edition))));
  const beforeYear = vc;
  if (id.year != null) vc = vc.filter((v) => inRange(id.year, v.productionFrom, v.productionTo));

  if (vc.length === 1) {
    r.variant = vc[0];
    r.variantMatch = beforeYear.length > 1 ? "inferred" : "exact";
    if (r.variantMatch === "inferred") r.notes.push(`Variante ${vc[0].name}${vc[0].code ? ` (${vc[0].code})` : ""} aus dem Baujahr abgeleitet.`);
  } else if (vc.length > 1) {
    r.variantMatch = "ambiguous";
    r.variantCandidates = vc;
    const codes = [...new Set(vc.map((v) => v.code ?? v.name))];
    r.notes.push(`Variante nicht eindeutig (${codes.join(", ")}) – variantenspezifische Hinweise werden nicht angezeigt.`);
    r.questions.push(`Welche Variante ist es genau (${codes.join(" oder ")})?`);
  }
  return r;
}

/**
 * Wählt die freigegebenen Einträge, die sicher auf dieses Exemplar zutreffen.
 * Variantengebundene Einträge nur bei eindeutiger Variante; baujahresgebundene
 * Einträge nur bei bekanntem Baujahr innerhalb des Zeitraums.
 */
export function applicableEntries(entries: KnEntry[], match: ResolveResult, year?: number, now = new Date()): KnEntry[] {
  if (!match.product || (match.productMatch !== "exact" && match.productMatch !== "inferred")) return [];
  return entries.filter((e) => {
    if (e.status !== "approved" || e.productId !== match.product!.id) return false;
    if (e.sourceClass === "ai_suggestion" || e.sourceClass === "community_unverified") return false;
    if (e.reviewDueAt && Date.parse(e.reviewDueAt) < now.getTime() && e.entryType === "recall") return false;
    if (e.variantIds.length) {
      if (!match.variant || (match.variantMatch !== "exact" && match.variantMatch !== "inferred")) return false;
      if (!e.variantIds.includes(match.variant.id)) return false;
    }
    if (e.yearFrom != null || e.yearTo != null) {
      if (year == null) return false;
      if (!inRange(year, e.yearFrom, e.yearTo)) return false;
    }
    return true;
  });
}

/** Normalisierter Titel für Duplikaterkennung je Produkt. */
export function entryDedupeKey(productId: string, entryType: string, title: string): string {
  const words = n(title)
    .split(" ")
    .filter((w) => w.length > 2 && !["der", "die", "das", "und", "bei", "mit", "von", "the", "and"].includes(w))
    .sort();
  return `${productId}|${entryType}|${[...new Set(words)].join("-")}`.slice(0, 300);
}

/** Ähnlichkeit zweier Titel (Jaccard über Wörter) – für Duplikatvorschläge. */
export function titleSimilarity(a: string, b: string): number {
  const wa = new Set(n(a).split(" ").filter((w) => w.length > 2));
  const wb = new Set(n(b).split(" ").filter((w) => w.length > 2));
  if (!wa.size || !wb.size) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter);
}

export function productNormKey(category: string, brand: string, family: string, generation?: string, bodyStyle?: string): string {
  return [category, brand, family, generation, bodyStyle].map((x) => n(x).replace(/\s/g, "-")).join("|");
}
