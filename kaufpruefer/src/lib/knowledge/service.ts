import "server-only";
/**
 * Wissensdatenbank – Datenbankzugriff, Abfrage für die Analyse, KI-Vorschläge,
 * Freigabeprozess, Versionshistorie, Duplikaterkennung und Statistiken.
 */
import type { Listing, Weakness } from "../domain/schemas";
import { getStore } from "../store";
import { newId, nowIso } from "../utils";
import { identifyProduct, normalizeText, type ProductIdentity } from "./identify";
import { ENTRY_TYPE_LABELS, SOURCE_CLASS_LABELS, type KnBrand, type KnEntry, type KnEntryHistory, type KnProduct, type KnSource, type KnVariant } from "./model";
import { applicableEntries, entryDedupeKey, productNormKey, resolveProduct, titleSimilarity, type ResolveResult } from "./resolve";
import type { KnowledgeEntry } from "./weaknesses";

const store = () => getStore();

/* ── Cache (Wissensabfragen sind leselastig) ─────────────────── */
let cacheVersion = 0;
const cache = new Map<string, { at: number; v: number; value: KnowledgeLookup }>();
const CACHE_MS = 5 * 60_000;
export function invalidateKnowledgeCache() {
  cacheVersion++;
  cache.clear();
}

/* ── Marken ──────────────────────────────────────────────────── */
export async function findBrand(name: string): Promise<KnBrand | null> {
  const k = normalizeText(name);
  const all = await store().tList<KnBrand>("kn_brands", { limit: 2000 });
  return all.find((b) => normalizeText(b.name) === k || b.aliases.some((a) => normalizeText(a) === k)) ?? null;
}

export async function ensureBrand(name: string, category: string, parentName?: string): Promise<KnBrand> {
  const found = await findBrand(name);
  if (found) {
    if (!found.categories.includes(category)) await store().tUpdate<KnBrand>("kn_brands", found.id, { categories: [...found.categories, category] });
    return found;
  }
  const parent = parentName && normalizeText(parentName) !== normalizeText(name) ? await ensureBrand(parentName, category) : null;
  return store().tInsert<KnBrand>("kn_brands", { id: newId("knb"), name: name.trim(), aliases: [], parentId: parent?.id, categories: [category], createdAt: nowIso() });
}

/* ── Abfrage für die Analyse ─────────────────────────────────── */
export interface KnowledgeLookup {
  identity: ProductIdentity;
  match: Pick<ResolveResult, "productMatch" | "variantMatch" | "notes" | "questions"> & { productId?: string; productName?: string; variantName?: string };
  /** Für die bestehende Pipeline aufbereitete, freigegebene Einträge (Schwachstellen u. Ä.) */
  entries: KnowledgeEntry[];
  /** Zusätzliche Besichtigungspunkte aus der Wissensdatenbank */
  checks: string[];
}

function costText(e: KnEntry): string | undefined {
  if (e.costMinEur == null && e.costMaxEur == null) return undefined;
  const f = (x: number) => x.toLocaleString("de-DE", { maximumFractionDigits: 0 });
  const range = e.costMinEur != null && e.costMaxEur != null ? `${f(e.costMinEur)}–${f(e.costMaxEur)} €` : `${e.costMinEur != null ? "ab " + f(e.costMinEur) : "bis " + f(e.costMaxEur!)} €`;
  return `${range}${e.costNote ? ` (${e.costNote})` : ""} – laut Quelle, regional unterschiedlich`;
}

export async function lookupKnowledge(listing: Listing): Promise<KnowledgeLookup> {
  const identity = identifyProduct(listing);
  const ck = `${identity.key}|${identity.year ?? ""}|${identity.engineCode ?? ""}|${identity.modelCode ?? ""}|${identity.storageGb ?? ""}|${identity.edition ?? ""}|${identity.reference ?? ""}|${identity.bodyStyle ?? ""}`;
  const hit = cache.get(ck);
  if (hit && hit.v === cacheVersion && Date.now() - hit.at < CACHE_MS) return hit.value;

  const empty: KnowledgeLookup = { identity, match: { productMatch: "none", variantMatch: "none", notes: [...identity.notes], questions: [...identity.questions] }, entries: [], checks: [] };
  if (!identity.brand || !identity.family) return empty;
  const brand = await findBrand(identity.brand);
  if (!brand) {
    empty.match.notes.push("Marke ist in der Wissensdatenbank noch nicht erfasst.");
    return empty;
  }
  const products = await store().tList<KnProduct>("kn_products", { eq: { category: identity.category, brandId: brand.id }, limit: 500 });
  const variants = products.length ? await store().tList<KnVariant>("kn_variants", { in: { productId: products.map((p) => p.id) }, limit: 3000 }) : [];
  const res = resolveProduct(identity, products, (pid) => variants.filter((v) => v.productId === pid));
  const raw = res.product ? await store().tList<KnEntry>("kn_entries", { eq: { productId: res.product.id, status: "approved" }, limit: 300 }) : [];
  const usable = applicableEntries(raw, res, identity.year);
  const sourceIds = [...new Set(usable.map((e) => e.sourceId).filter((x): x is string => !!x))];
  const sources = sourceIds.length ? await store().tList<KnSource>("kn_sources", { in: { id: sourceIds } }) : [];
  const src = new Map(sources.map((s) => [s.id, s]));

  const appliesTo = [res.product?.displayName, res.variant ? `${res.variant.name}${res.variant.code ? ` (${res.variant.code})` : ""}` : undefined].filter(Boolean).join(" · ");
  const entries: KnowledgeEntry[] = usable
    .filter((e) => e.entryType !== "inspection_check")
    .map((e) => {
      const s = e.sourceId ? src.get(e.sourceId) : undefined;
      const years = e.yearFrom || e.yearTo ? ` (${e.yearFrom ?? "…"}–${e.yearTo ?? "…"})` : "";
      return {
        id: e.id,
        category: listing.category,
        brand: identity.brand!,
        modelPattern: "",
        title: e.entryType === "weakness" || e.entryType === "defect" ? e.title : `${ENTRY_TYPE_LABELS[e.entryType]}: ${e.title}`,
        detail: e.detail,
        appliesTo: `${appliesTo}${years}`,
        severity: e.severity,
        checkAdvice: e.checkAdvice,
        repairCostHint: costText(e),
        sourceUrl: s?.url,
        sourceLabel: `DEAL-NIVO Wissensdatenbank · ${SOURCE_CLASS_LABELS[e.sourceClass]}${s ? ` · ${s.title}` : ""}`,
        reviewedAt: (e.reviewedAt ?? e.collectedAt).slice(0, 10),
        verified: true,
      };
    });
  const checks = usable.filter((e) => e.entryType === "inspection_check").map((e) => (e.checkAdvice ? `${e.title}: ${e.checkAdvice}` : e.title));

  const value: KnowledgeLookup = {
    identity,
    match: {
      productMatch: res.productMatch,
      variantMatch: res.variantMatch,
      productId: res.product?.id,
      productName: res.product?.displayName,
      variantName: res.variant ? `${res.variant.name}${res.variant.code ? ` (${res.variant.code})` : ""}` : undefined,
      notes: [...identity.notes.filter((x) => !(res.variant && /Motorcode/.test(x))), ...res.notes],
      questions: [...identity.questions, ...res.questions],
    },
    entries,
    checks,
  };
  cache.set(ck, { at: Date.now(), v: cacheVersion, value });
  return value;
}

/* ── Wissenserweiterung aus Analysen (KI-Vorschläge, ungeprüft) ─ */

/**
 * Legt für ein unbekanntes Produkt einen (ungeprüften) Katalogeintrag an und
 * speichert die KI-Modellhinweise der Analyse als Vorschläge zur Prüfung.
 * Nichts davon erscheint in Berichten, bevor ein Admin es freigibt.
 */
export async function proposeFromAnalysis(listing: Listing, hints: Weakness[], actor: string): Promise<{ productId?: string; proposed: number }> {
  const id = identifyProduct(listing);
  if (!id.brand || !id.family) return { proposed: 0 };
  // Fahrzeuge ohne eindeutige Baureihe nicht automatisch anlegen (Gefahr der Vermischung)
  if (id.category === "vehicle" && !id.generation) {
    const known = await lookupKnowledge(listing);
    if (!known.match.productId) return { proposed: 0 };
    return { productId: known.match.productId, proposed: await addProposals(known.match.productId, hints, actor) };
  }
  const known = await lookupKnowledge(listing);
  if (known.match.productMatch === "ambiguous") return { proposed: 0 };
  let productId = known.match.productId;
  if (!productId) {
    const brand = await ensureBrand(id.brand, id.category, id.manufacturer);
    const normKey = productNormKey(id.category, brand.name, id.family, id.generation, id.bodyStyle);
    const existing = await store().tList<KnProduct>("kn_products", { eq: { normKey }, limit: 1 });
    productId =
      existing[0]?.id ??
      (
        await store().tInsert<KnProduct>("kn_products", {
          id: newId("knp"),
          category: id.category,
          brandId: brand.id,
          family: id.family,
          generation: id.generation,
          bodyStyle: id.bodyStyle,
          displayName: [brand.name, id.family, id.generation && `(${id.generation})`, id.bodyStyle].filter(Boolean).join(" "),
          aliases: [],
          modelNumbers: id.reference ? [id.reference] : [],
          specs: {},
          normKey,
          origin: "auto",
          verified: false,
          createdAt: nowIso(),
        })
      ).id;
    invalidateKnowledgeCache();
  }
  return { productId, proposed: await addProposals(productId, hints, actor) };
}

async function addProposals(productId: string, hints: Weakness[], actor: string): Promise<number> {
  const aiHints = hints.filter((h) => h.claim.source.type === "ai_model_knowledge").slice(0, 8);
  if (!aiHints.length) return 0;
  const existing = await store().tList<KnEntry>("kn_entries", { eq: { productId }, limit: 500 });
  let n = 0;
  for (const h of aiHints) {
    const dedupeKey = entryDedupeKey(productId, "weakness", h.title);
    if (existing.some((e) => e.dedupeKey === dedupeKey || titleSimilarity(e.title, h.title) >= 0.7)) continue;
    const e = await createEntry(
      {
        productId,
        variantIds: [],
        entryType: "weakness",
        title: h.title,
        detail: `${h.detail}\n\nGilt laut KI für: ${h.appliesTo}`,
        severity: h.severity,
        checkAdvice: h.checkAdvice,
        sourceClass: "ai_suggestion",
        confidence: "low",
        status: "pending_review",
      },
      actor,
      "created",
    );
    existing.push(e);
    n++;
  }
  return n;
}

/* ── Einträge: Anlegen, Ändern, Freigabe, Historie ───────────── */

export type NewEntry = Omit<KnEntry, "id" | "version" | "dedupeKey" | "collectedAt" | "createdAt" | "createdBy"> & { collectedAt?: string };

async function logHistory(entry: KnEntry, action: KnEntryHistory["action"], actor: string) {
  await store().tInsert<KnEntryHistory>("kn_entry_history", { id: newId("knh"), entryId: entry.id, version: entry.version, action, snapshot: entry, actor, at: nowIso() });
}

export async function createEntry(input: NewEntry, actor: string, action: KnEntryHistory["action"] = "created"): Promise<KnEntry> {
  // KI-Vorschläge und unbestätigte Berichte können nie direkt freigegeben angelegt werden
  // Freigegeben nur mit Quelle und nie für KI-Vorschläge/unbestätigte Berichte (auch per DB-Constraint gesichert)
  const status =
    input.sourceClass === "ai_suggestion" || input.sourceClass === "community_unverified" || (input.status === "approved" && !input.sourceId) ? "pending_review" : input.status;
  const at = nowIso();
  const e: KnEntry = {
    ...input,
    status,
    id: newId("kne"),
    version: 1,
    dedupeKey: entryDedupeKey(input.productId, input.entryType, input.title),
    collectedAt: input.collectedAt ?? at,
    createdAt: at,
    createdBy: actor,
    reviewedAt: status === "approved" ? at : undefined,
    reviewedBy: status === "approved" ? actor : undefined,
  };
  await store().tInsert<KnEntry>("kn_entries", e);
  await logHistory(e, action, actor);
  invalidateKnowledgeCache();
  return e;
}

export async function updateEntry(id: string, patch: Partial<NewEntry>, actor: string): Promise<KnEntry | null> {
  const cur = await store().tGet<KnEntry>("kn_entries", id);
  if (!cur) return null;
  const next: Partial<KnEntry> = { ...patch, version: cur.version + 1, updatedAt: nowIso() };
  if (patch.title || patch.entryType) next.dedupeKey = entryDedupeKey(cur.productId, patch.entryType ?? cur.entryType, patch.title ?? cur.title);
  // Inhaltliche Änderung an einem freigegebenen Eintrag → erneut prüfen
  if (cur.status === "approved" && (patch.detail || patch.title || patch.costMinEur != null || patch.costMaxEur != null)) next.status = "pending_review";
  const e = await store().tUpdate<KnEntry>("kn_entries", id, next);
  if (e) await logHistory(e, "updated", actor);
  invalidateKnowledgeCache();
  return e;
}

export async function reviewEntry(id: string, decision: "approved" | "rejected" | "outdated", actor: string, opts: { reviewDueAt?: string } = {}): Promise<KnEntry | null> {
  const cur = await store().tGet<KnEntry>("kn_entries", id);
  if (!cur) return null;
  if (decision === "approved") {
    // KI-Vorschläge dürfen nur mit hinterlegter, nicht-KI-Quelle freigegeben werden
    if (cur.sourceClass === "ai_suggestion" || cur.sourceClass === "community_unverified")
      throw Object.assign(new Error("Vor der Freigabe eine überprüfbare Quelle hinterlegen und die Herkunft (z. B. Fachquelle) setzen."), { code: "needs_source" });
    if (!cur.sourceId) throw Object.assign(new Error("Freigabe nur mit hinterlegter Quelle."), { code: "needs_source" });
  }
  const e = await store().tUpdate<KnEntry>("kn_entries", id, {
    status: decision,
    version: cur.version + 1,
    reviewedAt: nowIso(),
    reviewedBy: actor,
    reviewDueAt: opts.reviewDueAt ?? (decision === "approved" ? new Date(Date.now() + 365 * 864e5).toISOString() : cur.reviewDueAt),
    updatedAt: nowIso(),
  });
  if (e) await logHistory(e, decision, actor);
  invalidateKnowledgeCache();
  return e;
}

export function entryHistory(entryId: string) {
  return store().tList<KnEntryHistory>("kn_entry_history", { eq: { entryId }, order: { field: "at", asc: false }, limit: 50 });
}

/* ── Duplikate & Statistik ───────────────────────────────────── */

export async function findDuplicateEntries(productId: string): Promise<{ a: KnEntry; b: KnEntry; similarity: number }[]> {
  const es = (await store().tList<KnEntry>("kn_entries", { eq: { productId }, limit: 500 })).filter((e) => e.status !== "rejected");
  const out: { a: KnEntry; b: KnEntry; similarity: number }[] = [];
  for (let i = 0; i < es.length; i++)
    for (let j = i + 1; j < es.length; j++) {
      const s = es[i].dedupeKey === es[j].dedupeKey ? 1 : titleSimilarity(es[i].title, es[j].title);
      if (s >= 0.6) out.push({ a: es[i], b: es[j], similarity: Math.round(s * 100) / 100 });
    }
  return out.sort((x, y) => y.similarity - x.similarity).slice(0, 50);
}

export async function findDuplicateProducts(): Promise<{ a: KnProduct; b: KnProduct }[]> {
  const ps = (await store().tList<KnProduct>("kn_products", { limit: 3000 })).filter((p) => !p.mergedInto);
  const out: { a: KnProduct; b: KnProduct }[] = [];
  const by = new Map<string, KnProduct[]>();
  for (const p of ps) {
    const k = `${p.category}|${p.brandId}|${normalizeText(p.family)}|${normalizeText(p.generation ?? "")}`;
    by.set(k, [...(by.get(k) ?? []), p]);
  }
  for (const group of by.values()) for (let i = 1; i < group.length; i++) out.push({ a: group[0], b: group[i] });
  return out;
}

export async function knowledgeStats() {
  const s = store();
  const [products, variants, sources, pending, approved, rejected, outdated, aiPending] = await Promise.all([
    s.tCount("kn_products"),
    s.tCount("kn_variants"),
    s.tCount("kn_sources"),
    s.tCount("kn_entries", { eq: { status: "pending_review" } }),
    s.tCount("kn_entries", { eq: { status: "approved" } }),
    s.tCount("kn_entries", { eq: { status: "rejected" } }),
    s.tCount("kn_entries", { eq: { status: "outdated" } }),
    s.tCount("kn_entries", { eq: { status: "pending_review", sourceClass: "ai_suggestion" } }),
  ]);
  const reviewDue = await s.tCount("kn_entries", { eq: { status: "approved" }, lte: { reviewDueAt: nowIso() } });
  const unverifiedProducts = await s.tCount("kn_products", { eq: { verified: false } });
  return { products, variants, sources, pending, approved, rejected, outdated, aiPending, reviewDue, unverifiedProducts };
}

/** Adapter für die Analyse-Pipeline. */
export async function knowledgeForPipeline(listing: Listing) {
  const k = await lookupKnowledge(listing);
  const id = k.identity;
  const label =
    k.match.productName
      ? [k.match.productName, k.match.variantName].filter(Boolean).join(" · ")
      : [id.brand, id.family, id.generation, id.modelCode, id.edition, id.reference, id.storageGb ? `${id.storageGb >= 1024 ? id.storageGb / 1024 + " TB" : id.storageGb + " GB"}` : undefined].filter(Boolean).join(" ") || "Nicht eindeutig erkannt";
  return {
    entries: k.entries,
    checks: k.checks,
    info: {
      label,
      confidence: id.confidence,
      productMatch: k.match.productMatch,
      variantMatch: k.match.variantMatch,
      productName: k.match.productName,
      variantName: k.match.variantName,
      knowledgeEntries: k.entries.length + k.checks.length,
      notes: [...new Set(k.match.notes)].slice(0, 6),
      questions: [...new Set(k.match.questions)].slice(0, 4),
    },
  };
}
