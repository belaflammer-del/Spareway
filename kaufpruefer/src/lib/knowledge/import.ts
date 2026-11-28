import "server-only";
/**
 * Import strukturierter Wissensdaten (CSV oder JSON) mit Validierung,
 * Vorschau und Duplikatprüfung. Der Import selbst nutzt dieselbe Prüfung.
 */
import { z } from "zod";
import { getStore } from "../store";
import { newId, nowIso } from "../utils";
import { parseCsv } from "./csv";
import { normalizeText } from "./identify";
import { ImportEntrySchema, ImportProductSchema, type ImportEntry, type ImportProduct, type KnEntry, type KnProduct, type KnSource, type KnVariant } from "./model";
import { entryDedupeKey, productNormKey, titleSimilarity } from "./resolve";
import { createEntry, ensureBrand, findBrand, invalidateKnowledgeCache } from "./service";

export type ImportKind = "products" | "entries";

export interface PreviewRow<T> {
  row: number;
  data?: T;
  action: "create" | "update" | "duplicate" | "product_missing" | "variant_missing" | "invalid";
  errors: string[];
  note?: string;
}
export interface ImportPreview {
  kind: ImportKind;
  products: PreviewRow<ImportProduct>[];
  entries: PreviewRow<ImportEntry>[];
  summary: { total: number; create: number; update: number; duplicate: number; invalid: number };
}

const MAX_ROWS = 2000;

/** CSV-Zeilen (eine Zeile je Variante) zu Produkten gruppieren. */
function productsFromCsv(rows: Record<string, string>[]): unknown[] {
  const by = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const k = [r.category, r.brand, r.family, r.generation, r.bodyStyle].join("|").toLowerCase();
    const p = by.get(k) ?? { ...r, variants: [] as unknown[] };
    if (r.variantName) (p.variants as unknown[]).push({ name: r.variantName, code: r.variantCode, aliases: r.variantAliases, productionFrom: r.variantFrom, productionTo: r.variantTo });
    by.set(k, p);
  }
  return [...by.values()];
}

export function parseImportFile(kind: ImportKind, filename: string, text: string): { items: unknown[]; error?: string } {
  if (text.length > 5_000_000) return { items: [], error: "Datei zu groß (max. 5 MB)" };
  try {
    if (/\.json$/i.test(filename) || /^\s*[[{]/.test(text)) {
      const j = JSON.parse(text);
      const items = Array.isArray(j) ? j : kind === "products" ? j.products : j.entries;
      if (!Array.isArray(items)) return { items: [], error: `JSON muss ein Array oder { ${kind}: [...] } enthalten` };
      return { items: items.slice(0, MAX_ROWS) };
    }
    const rows = parseCsv(text).slice(0, MAX_ROWS);
    return { items: kind === "products" ? productsFromCsv(rows) : rows };
  } catch (e) {
    return { items: [], error: `Datei konnte nicht gelesen werden: ${(e as Error).message.slice(0, 120)}` };
  }
}

const zErr = (e: z.ZodError) => e.issues.slice(0, 4).map((i) => `${i.path.join(".") || "Zeile"}: ${i.message}`);

export async function previewImport(kind: ImportKind, items: unknown[]): Promise<ImportPreview> {
  const store = getStore();
  const prev: ImportPreview = { kind, products: [], entries: [], summary: { total: items.length, create: 0, update: 0, duplicate: 0, invalid: 0 } };
  const allProducts = await store.tList<KnProduct>("kn_products", { limit: 5000 });
  const brands = new Map<string, string>();
  const brandId = async (name: string) => {
    const k = normalizeText(name);
    if (!brands.has(k)) brands.set(k, (await findBrand(name))?.id ?? "");
    return brands.get(k) || undefined;
  };
  const seen = new Set<string>();

  if (kind === "products") {
    for (const [i, raw] of items.entries()) {
      const p = ImportProductSchema.safeParse(raw);
      if (!p.success) {
        prev.products.push({ row: i + 1, action: "invalid", errors: zErr(p.error) });
        continue;
      }
      const d = p.data;
      const bid = await brandId(d.brand);
      const key = productNormKey(d.category, d.brand, d.family, d.generation, d.bodyStyle);
      const existing = allProducts.find((x) => x.normKey === key) ?? (bid ? allProducts.find((x) => x.brandId === bid && x.category === d.category && normalizeText(x.family) === normalizeText(d.family) && normalizeText(x.generation ?? "") === normalizeText(d.generation ?? "")) : undefined);
      if (seen.has(key)) prev.products.push({ row: i + 1, data: d, action: "duplicate", errors: [], note: "Doppelt in der Datei" });
      else prev.products.push({ row: i + 1, data: d, action: existing ? "update" : "create", errors: [], note: existing ? `Ergänzt ${existing.displayName}` : undefined });
      seen.add(key);
    }
  } else {
    for (const [i, raw] of items.entries()) {
      const p = ImportEntrySchema.safeParse(raw);
      if (!p.success) {
        prev.entries.push({ row: i + 1, action: "invalid", errors: zErr(p.error) });
        continue;
      }
      const d = p.data;
      const bid = await brandId(d.brand);
      const prod = bid
        ? allProducts.find((x) => !x.mergedInto && x.brandId === bid && x.category === d.category && normalizeText(x.family) === normalizeText(d.family) && normalizeText(x.generation ?? "") === normalizeText(d.generation ?? ""))
        : undefined;
      if (!prod) {
        prev.entries.push({ row: i + 1, data: d, action: "product_missing", errors: [`Produkt ${d.brand} ${d.family}${d.generation ? ` (${d.generation})` : ""} nicht im Katalog – zuerst Produkte importieren`] });
        continue;
      }
      if (d.variants.length) {
        const vs = await store.tList<KnVariant>("kn_variants", { eq: { productId: prod.id } });
        const missing = d.variants.filter((v) => !vs.some((x) => [x.name, x.code, ...x.aliases].some((a) => a && normalizeText(a) === normalizeText(v))));
        if (missing.length) {
          prev.entries.push({ row: i + 1, data: d, action: "variant_missing", errors: [`Variante(n) nicht gefunden: ${missing.join(", ")}`] });
          continue;
        }
      }
      const key = entryDedupeKey(prod.id, d.entryType, d.title);
      const existing = await store.tList<KnEntry>("kn_entries", { eq: { productId: prod.id }, limit: 500 });
      const dup = existing.find((e) => e.status !== "rejected" && (e.dedupeKey === key || titleSimilarity(e.title, d.title) >= 0.75));
      if (dup || seen.has(key)) prev.entries.push({ row: i + 1, data: d, action: "duplicate", errors: [], note: dup ? `Ähnlich: „${dup.title}“` : "Doppelt in der Datei" });
      else prev.entries.push({ row: i + 1, data: d, action: "create", errors: [], note: prod.displayName });
      seen.add(key);
    }
  }
  for (const r of [...prev.products, ...prev.entries]) {
    if (r.action === "create") prev.summary.create++;
    else if (r.action === "update") prev.summary.update++;
    else if (r.action === "duplicate") prev.summary.duplicate++;
    else prev.summary.invalid++;
  }
  return prev;
}

async function ensureSource(d: ImportEntry): Promise<string | undefined> {
  if (!d.sourceUrl && !d.sourceTitle) return undefined;
  const store = getStore();
  if (d.sourceUrl) {
    const hit = await store.tList<KnSource>("kn_sources", { eq: { url: d.sourceUrl }, limit: 1 });
    if (hit[0]) return hit[0].id;
  }
  const s = await store.tInsert<KnSource>("kn_sources", {
    id: newId("kns"),
    title: d.sourceTitle ?? d.sourceUrl!,
    url: d.sourceUrl,
    publisher: d.sourcePublisher,
    sourceClass: d.sourceClass,
    publishedAt: d.publishedAt,
    license: d.license,
    createdAt: nowIso(),
  });
  return s.id;
}

/** Führt den Import aus (nur Zeilen mit Aktion create/update). */
export async function commitImport(kind: ImportKind, items: unknown[], actor: string, opts: { approveWithSource?: boolean } = {}) {
  const preview = await previewImport(kind, items);
  const store = getStore();
  let created = 0;
  let updated = 0;
  if (kind === "products") {
    for (const r of preview.products) {
      if ((r.action !== "create" && r.action !== "update") || !r.data) continue;
      const d = r.data;
      const brand = await ensureBrand(d.brand, d.category);
      const normKey = productNormKey(d.category, brand.name, d.family, d.generation, d.bodyStyle);
      let prod = (await store.tList<KnProduct>("kn_products", { eq: { normKey }, limit: 1 }))[0];
      const fields = {
        aliases: [...new Set([...(prod?.aliases ?? []), ...d.aliases])],
        productionFrom: d.productionFrom ?? prod?.productionFrom,
        productionTo: d.productionTo ?? prod?.productionTo,
        modelNumbers: [...new Set([...(prod?.modelNumbers ?? []), ...d.modelNumbers])],
        region: d.region ?? prod?.region,
        specs: { ...(prod?.specs ?? {}), ...(d.specs ?? {}) },
      };
      if (prod) {
        prod = (await store.tUpdate<KnProduct>("kn_products", prod.id, { ...fields, updatedAt: nowIso() }))!;
        updated++;
      } else {
        prod = await store.tInsert<KnProduct>("kn_products", {
          id: newId("knp"),
          category: d.category,
          brandId: brand.id,
          family: d.family,
          generation: d.generation,
          bodyStyle: d.bodyStyle,
          displayName: d.displayName ?? [brand.name, d.family, d.generation && `(${d.generation})`, d.bodyStyle].filter(Boolean).join(" "),
          normKey,
          origin: "import",
          verified: true,
          createdAt: nowIso(),
          ...fields,
        });
        created++;
      }
      const vs = await store.tList<KnVariant>("kn_variants", { eq: { productId: prod.id } });
      for (const v of d.variants ?? []) {
        const vk = normalizeText(`${v.name} ${v.code ?? ""}`);
        if (vs.some((x) => x.normKey === vk)) continue;
        vs.push(
          await store.tInsert<KnVariant>("kn_variants", {
            id: newId("knv"),
            productId: prod.id,
            name: v.name,
            code: v.code,
            aliases: v.aliases,
            productionFrom: v.productionFrom,
            productionTo: v.productionTo,
            specs: v.specs ?? {},
            normKey: vk,
            createdAt: nowIso(),
          }),
        );
      }
    }
  } else {
    const products = await store.tList<KnProduct>("kn_products", { limit: 5000 });
    for (const r of preview.entries) {
      if (r.action !== "create" || !r.data) continue;
      const d = r.data;
      const bid = (await findBrand(d.brand))!.id;
      const prod = products.find((x) => !x.mergedInto && x.brandId === bid && x.category === d.category && normalizeText(x.family) === normalizeText(d.family) && normalizeText(x.generation ?? "") === normalizeText(d.generation ?? ""))!;
      const vs = d.variants.length ? await store.tList<KnVariant>("kn_variants", { eq: { productId: prod.id } }) : [];
      const variantIds = d.variants.map((v) => vs.find((x) => [x.name, x.code, ...x.aliases].some((a) => a && normalizeText(a) === normalizeText(v)))!.id);
      const sourceId = await ensureSource(d);
      await createEntry(
        {
          productId: prod.id,
          variantIds,
          yearFrom: d.yearFrom,
          yearTo: d.yearTo,
          entryType: d.entryType,
          title: d.title,
          detail: d.detail,
          severity: d.severity,
          checkAdvice: d.checkAdvice,
          costMinEur: d.costMinEur,
          costMaxEur: d.costMaxEur,
          costNote: d.costNote,
          sourceId,
          sourceClass: d.sourceClass,
          confidence: d.confidence,
          publishedAt: d.publishedAt,
          status: opts.approveWithSource && sourceId ? "approved" : "pending_review",
          reviewDueAt: new Date(Date.now() + 365 * 864e5).toISOString(),
        },
        actor,
        "imported",
      );
      created++;
    }
  }
  invalidateKnowledgeCache();
  return { created, updated, preview: preview.summary };
}
