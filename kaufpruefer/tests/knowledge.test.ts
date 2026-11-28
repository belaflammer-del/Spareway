/**
 * V5 – Produktwissensdatenbank. Alle Katalog- und Wissensdaten in diesem Test
 * sind TESTDATEN (Quellen: example.org) und keine Fachaussagen.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import type { Listing, Weakness } from "@/lib/domain/schemas";
import { identifyProduct, normalizeText } from "@/lib/knowledge/identify";
import { commitImport, parseImportFile, previewImport } from "@/lib/knowledge/import";
import type { KnEntry, KnProduct, KnVariant } from "@/lib/knowledge/model";
import { applicableEntries, resolveProduct } from "@/lib/knowledge/resolve";
import { entryHistory, invalidateKnowledgeCache, lookupKnowledge, proposeFromAnalysis, reviewEntry } from "@/lib/knowledge/service";
import { LocalStore } from "@/lib/store/local";

const L = (x: Partial<Listing>): Listing => ({ platform: "other", category: "vehicle", images: [], provenance: {}, ...x }) as Listing;

describe("Produktidentifikation", () => {
  it("vereinheitlicht Schreibweisen", () => {
    expect(normalizeText("BMW 320 d Touring")).toBe("bmw 320d touring");
    expect(normalizeText("iPhone 15 Pro 256 GB")).toBe("iphone 15 pro 256gb");
  });
  it("erkennt BMW-Baureihe, Modell, Bauform und Motor", () => {
    const id = identifyProduct(L({ brand: "BMW", model: "320d Touring F31", engine: "B47D20", year: 2016 }));
    expect(id).toMatchObject({ brand: "BMW", family: "3er", generation: "F31", modelCode: "320d", bodyStyle: "Touring", engineCode: "B47D20", year: 2016, confidence: "exact" });
  });
  it("hält F30/F31/G20/G21 auseinander", () => {
    for (const g of ["F30", "F31", "G20", "G21"]) expect(identifyProduct(L({ brand: "BMW", title: `BMW 320d ${g}` })).generation).toBe(g);
  });
  it("verwechselt Kraftstoff E10 nicht mit einer Baureihe", () => {
    expect(identifyProduct(L({ brand: "BMW", title: "BMW 320i tankt Super E10" })).generation).toBeUndefined();
  });
  it("erkennt Elektronik, Konsolen und Uhren", () => {
    expect(identifyProduct(L({ category: "electronics", title: "Apple iPhone 15 Pro 256 GB Titan" }))).toMatchObject({ brand: "Apple", family: "iPhone 15 Pro", storageGb: 256 });
    expect(identifyProduct(L({ category: "gaming_collectibles", title: "PS5 Slim Disc Edition" }))).toMatchObject({ brand: "Sony", family: "PlayStation 5", edition: "Slim Disc" });
    expect(identifyProduct(L({ category: "watches_jewelry", brand: "Rolex", title: "Rolex Submariner Date 126610LN" }))).toMatchObject({ family: "Submariner", reference: "126610LN" });
  });
  it("dokumentiert Unsicherheit statt zu raten", () => {
    const id = identifyProduct(L({ category: "watches_jewelry", brand: "Rolex", title: "Rolex Submariner" }));
    expect(id.reference).toBeUndefined();
    expect(id.questions.join(" ")).toMatch(/Referenznummer/);
  });
});

// ── Testkatalog (TESTDATEN) ───────────────────────────────────
const P = (id: string, generation: string, bodyStyle: string, from: number, to?: number): KnProduct => ({
  id, category: "vehicle", brandId: "b", family: "3er", generation, bodyStyle, displayName: `BMW 3er ${generation}`, aliases: [], productionFrom: from, productionTo: to,
  modelNumbers: [], specs: {}, normKey: id, origin: "import", verified: true, createdAt: "2026-01-01",
});
const products = [P("f30", "F30", "Limousine", 2012, 2019), P("f31", "F31", "Touring", 2012, 2019), P("g20", "G20", "Limousine", 2019), P("g21", "G21", "Touring", 2019)];
const V = (id: string, productId: string, name: string, code: string, from: number, to?: number): KnVariant => ({ id, productId, name, code, aliases: [], productionFrom: from, productionTo: to, specs: {}, normKey: id, createdAt: "2026-01-01" });
const variants = [V("f31n47", "f31", "320d", "N47D20", 2012, 2015), V("f31b47", "f31", "320d", "B47D20", 2015, 2019), V("g21b47", "g21", "320d", "B47D20", 2019)];
const E = (id: string, productId: string, variantIds: string[], extra: Partial<KnEntry> = {}): KnEntry => ({
  id, productId, variantIds, entryType: "weakness", title: id, detail: "TESTDATEN", severity: "medium", sourceId: "s", sourceClass: "expert", confidence: "medium",
  status: "approved", version: 1, dedupeKey: id, collectedAt: "2026-01-01", createdBy: "test", createdAt: "2026-01-01", ...extra,
});
const entries = [E("f31-n47-only", "f31", ["f31n47"]), E("f31-b47-only", "f31", ["f31b47"]), E("f31-all", "f31", []), E("g21-all", "g21", []), E("f31-ai", "f31", [], { sourceClass: "ai_suggestion", status: "pending_review" })];

function run(x: Partial<Listing>) {
  const id = identifyProduct(L({ brand: "BMW", ...x }));
  const r = resolveProduct(id, products, (pid) => variants.filter((v) => v.productId === pid));
  return { r, ids: applicableEntries(entries, r, id.year).map((e) => e.id) };
}

describe("Zuordnung ohne Vermischung", () => {
  it("Touring 2014 → F31 abgeleitet, N47-Variante → nur passende Einträge", () => {
    const { r, ids } = run({ model: "320d Touring", year: 2014 });
    expect(r.product?.id).toBe("f31");
    expect(r.productMatch).toBe("inferred");
    expect(r.variant?.code).toBe("N47D20");
    expect(ids.sort()).toEqual(["f31-all", "f31-n47-only"]);
  });
  it("G21 erhält nie F31-Wissen", () => {
    const { r, ids } = run({ model: "320d G21", year: 2020 });
    expect(r.product?.id).toBe("g21");
    expect(ids).toEqual(["g21-all"]);
  });
  it("Touring 2019 ist mehrdeutig (F31/G21) → keine Einträge, gezielte Rückfrage", () => {
    const { r, ids } = run({ model: "320d Touring", year: 2019 });
    expect(r.productMatch).toBe("ambiguous");
    expect(ids).toEqual([]);
    expect(r.questions.join(" ")).toMatch(/F31 oder G21/);
  });
  it("F31 im Übergangsjahr 2015 → Motor unklar → nur produktweite Einträge", () => {
    const { r, ids } = run({ model: "320d F31", year: 2015 });
    expect(r.variantMatch).toBe("ambiguous");
    expect(ids).toEqual(["f31-all"]);
  });
  it("ausdrücklicher Motorcode entscheidet", () => {
    const { ids } = run({ model: "320d F31", engine: "B47D20", year: 2015 });
    expect(ids.sort()).toEqual(["f31-all", "f31-b47-only"]);
  });
  it("unbekannte Baureihe → keine Übernahme anderer Baureihen", () => {
    const { r, ids } = run({ model: "320d E91", year: 2010 });
    expect(r.productMatch).toBe("none");
    expect(ids).toEqual([]);
  });
  it("ungeprüfte KI-Vorschläge erscheinen nie", () => {
    const { ids } = run({ model: "320d F31", engine: "N47D20", year: 2013 });
    expect(ids).not.toContain("f31-ai");
  });
  it("baujahresgebundene Einträge nur mit bekanntem Baujahr", () => {
    const id = identifyProduct(L({ brand: "BMW", model: "320d G21" }));
    const r = resolveProduct(id, products, () => []);
    expect(applicableEntries([E("y", "g21", [], { yearFrom: 2019, yearTo: 2021 })], r, undefined)).toEqual([]);
  });
});

describe("Wissensdatenbank mit Speicher, Import und Freigabe", () => {
  let store: LocalStore;
  beforeEach(() => {
    store = new LocalStore(path.join(mkdtempSync(path.join(tmpdir(), "kn-")), "db.json"));
    (globalThis as unknown as { __kkStore: LocalStore }).__kkStore = store;
    invalidateKnowledgeCache();
  });

  const productCsv = [
    "category;brand;family;generation;bodyStyle;productionFrom;productionTo;variantName;variantCode;variantFrom;variantTo",
    "vehicle;BMW;3er;F31;Touring;2012;2019;320d;N47D20;2012;2015",
    "vehicle;BMW;3er;F31;Touring;2012;2019;320d;B47D20;2015;2019",
    "vehicle;BMW;3er;G21;Touring;2019;;320d;B47D20;2019;",
  ].join("\n");
  const entryJson = JSON.stringify({
    entries: [
      { category: "vehicle", brand: "BMW", family: "3er", generation: "F31", variants: ["N47D20"], entryType: "weakness", title: "TESTDATEN Steuerkette prüfen", detail: "TESTDATEN – keine Fachaussage", severity: "high", sourceTitle: "Testquelle", sourceUrl: "https://example.org/test-1", sourceClass: "expert" },
      { category: "vehicle", brand: "BMW", family: "3er", generation: "F31", entryType: "repair_cost", title: "TESTDATEN Kosten", detail: "TESTDATEN", costMinEur: 100, costMaxEur: 50 },
      { category: "vehicle", brand: "BMW", family: "3er", generation: "E46", entryType: "weakness", title: "TESTDATEN unbekannt", detail: "TESTDATEN" },
    ],
  });

  it("Import mit Vorschau, Validierung und Duplikatprüfung", async () => {
    const pf = parseImportFile("products", "p.csv", productCsv);
    expect((await previewImport("products", pf.items)).summary).toMatchObject({ create: 2 });
    await commitImport("products", pf.items, "admin@test");
    expect((await previewImport("products", pf.items)).summary).toMatchObject({ create: 0, update: 2 });
    expect(await store.tCount("kn_variants")).toBe(3);

    const ef = parseImportFile("entries", "e.json", entryJson);
    const prev = await previewImport("entries", ef.items);
    expect(prev.entries.map((e) => e.action)).toEqual(["create", "invalid", "product_missing"]);
    await commitImport("entries", ef.items, "admin@test", { approveWithSource: true });
    expect((await previewImport("entries", ef.items)).entries[0].action).toBe("duplicate");
  });

  it("Abfrage liefert freigegebenes Wissen mit Quelle – nur für die passende Variante", async () => {
    await commitImport("products", parseImportFile("products", "p.csv", productCsv).items, "admin@test");
    await commitImport("entries", parseImportFile("entries", "e.json", entryJson).items, "admin@test", { approveWithSource: true });
    const hit = await lookupKnowledge(L({ brand: "BMW", model: "320d Touring", year: 2013 }));
    expect(hit.match.productName).toMatch(/F31/);
    expect(hit.entries).toHaveLength(1);
    expect(hit.entries[0].sourceUrl).toBe("https://example.org/test-1");
    expect(hit.entries[0].sourceLabel).toMatch(/Seriöse Fachquelle/);
    const b47 = await lookupKnowledge(L({ brand: "BMW", model: "320d Touring", year: 2017 }));
    expect(b47.entries).toHaveLength(0);
  });

  it("KI-Vorschläge werden ungeprüft gespeichert und lassen sich nicht ohne Quelle freigeben", async () => {
    await commitImport("products", parseImportFile("products", "p.csv", productCsv).items, "admin@test");
    const hint: Weakness = {
      id: "w", title: "TESTDATEN KI-Hinweis", detail: "x", appliesTo: "320d", severity: "medium",
      claim: { id: "c", statement: "x", source: { type: "ai_model_knowledge", label: "KI" }, confidence: "low", verified: false, collectedAt: "2026-01-01" },
    };
    const listing = L({ brand: "BMW", model: "320d F31", engine: "N47D20", year: 2013 });
    const r = await proposeFromAnalysis(listing, [hint], "analysis:test");
    expect(r.proposed).toBe(1);
    expect((await proposeFromAnalysis(listing, [hint], "analysis:test")).proposed).toBe(0); // keine Duplikate
    const [e] = await store.tList<KnEntry>("kn_entries", {});
    expect(e).toMatchObject({ status: "pending_review", sourceClass: "ai_suggestion" });
    await expect(reviewEntry(e.id, "approved", "admin@test")).rejects.toThrow(/Quelle/);
    expect((await lookupKnowledge(listing)).entries).toHaveLength(0);
    expect((await entryHistory(e.id))[0].action).toBe("created");
  });

  it("legt für Fahrzeuge ohne Baureihe kein neues Produkt an", async () => {
    const r = await proposeFromAnalysis(L({ brand: "BMW", model: "320d" }), [], "analysis:test");
    expect(r.proposed).toBe(0);
    expect(await store.tCount("kn_products")).toBe(0);
  });
});
