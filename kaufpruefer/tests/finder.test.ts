import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { parseQueryRules } from "@/lib/finder/parse";
import { mapEbayItems, type FinderProvider } from "@/lib/finder/providers";
import type { FinderOffer, SearchSpec } from "@/lib/finder/schemas";
import { passesHardFilters, scoreOffer, sortOffers } from "@/lib/finder/score";
import { finderRunJobHandler, runSearch, saveSearch, setFinderProvidersForTest, setMark } from "@/lib/finder/service";
import { LocalStore } from "@/lib/store/local";

describe("Suchanfrage verstehen (regelbasiert)", () => {
  it("BMW 330d Touring ab 2016, max 20.000 €, unter 150.000 km, Automatik", () => {
    const { spec } = parseQueryRules("BMW 330d Touring ab 2016, maximal 20.000 €, unter 150.000 km, Automatik.");
    expect(spec).toMatchObject({ category: "vehicle", brand: "BMW", model: "3er", priceMaxEur: 20000, yearMin: 2016, mileageMaxKm: 150000, transmission: "automatic", fuel: "diesel" });
    expect(spec.variant).toMatch(/330d/);
    expect(spec.variant).toMatch(/Touring/);
  });
  it("iPhone 15 Pro, mind. 256 GB, guter Akku, max 550 €", () => {
    const { spec } = parseQueryRules("iPhone 15 Pro mit mindestens 256 GB, gutem Akku und maximal 550 €.");
    expect(spec).toMatchObject({ category: "electronics", brand: "Apple", model: "iPhone 15 Pro", storageMinGb: 256, priceMaxEur: 550, batteryMinPct: 85 });
  });
  it("Moncler Maya Schwarz Größe M max 600 €", () => {
    const { spec } = parseQueryRules("Moncler Maya in Schwarz, Größe M, maximal 600 €.");
    expect(spec).toMatchObject({ category: "fashion", brand: "Moncler", size: "M", color: "schwarz", priceMaxEur: 600 });
  });
  it("Ausschlüsse und PLZ", () => {
    const { spec } = parseQueryRules("PS5 Slim bis 350 € ohne Controller, 10115 Umkreis 30 km");
    expect(spec).toMatchObject({ category: "gaming_collectibles", brand: "Sony", priceMaxEur: 350, postalCode: "10115", radiusKm: 30 });
    expect(spec.exclude).toContain("controller");
  });
});

const offer = (x: Partial<FinderOffer>): FinderOffer => ({ key: `t:${Math.random()}`, provider: "test", platform: "Test", title: "BMW 330d Touring", url: "https://example.org/x", fetchedAt: "2026-11-01", attributes: {}, ...x });
const spec: SearchSpec = { category: "vehicle", brand: "BMW", model: "3er", variant: "330d Touring", priceMaxEur: 20000, yearMin: 2016, mileageMaxKm: 150000, transmission: "automatic", condition: "any", mustHave: [], exclude: ["unfall"] };

describe("Vorbewertung", () => {
  it("unterscheidet erfüllt, nicht erfüllt und unbekannt", () => {
    const s = scoreOffer(offer({ title: "BMW 3er 330d Touring Automatik 2017 140.000 km", priceEur: 18500, year: 2017, mileageKm: 140000 }), spec, [], {});
    expect(s.met).toEqual(expect.arrayContaining(["bis 20.000 €", "Baujahr ab 2016", "Automatik"]));
    expect(s.unmet).toEqual([]);
    const u = scoreOffer(offer({ title: "BMW 3er 330d", priceEur: 19000 }), spec, [], {});
    expect(u.unknown).toEqual(expect.arrayContaining(["Baujahr ab 2016", "unter 150.000 km"]));
    expect(u.match).toBeLessThan(s.match);
  });
  it("Warnsignale und auffällig günstige Angebote → Vorsicht", () => {
    expect(scoreOffer(offer({ title: "BMW 330d Motorschaden Bastler", priceEur: 5000 }), spec, [], {}).preLabel).toBe("caution");
    expect(scoreOffer(offer({ title: "BMW 3er 330d Touring", priceEur: 6000, year: 2018 }), spec, [], { median: 18000 }).flags.join()).toMatch(/Deutlich günstiger/);
  });
  it("ohne Preis und Daten keine Scheinpräzision", () => {
    expect(scoreOffer(offer({ title: "BMW" }), spec, [], {})).toMatchObject({ pre: null, preLabel: "insufficient" });
  });
  it("harte Filter: Ausschlüsse und deutlich über Budget", () => {
    expect(passesHardFilters(offer({ title: "330d Touring Unfall", priceEur: 15000 }), spec)).toBe(false);
    expect(passesHardFilters(offer({ priceEur: 25000 }), spec)).toBe(false);
    expect(passesHardFilters(offer({ priceEur: 19999 }), spec)).toBe(true);
  });
  it("Prioritäten verändern die Reihenfolge nachvollziehbar", () => {
    const cheap = scoreOffer(offer({ key: "a", title: "BMW 3er 330d Touring", priceEur: 15000, year: 2016, mileageKm: 149000 }), spec, ["low_price"], { median: 18000 });
    const young = scoreOffer(offer({ key: "b", title: "BMW 3er 330d Touring", priceEur: 19500, year: 2020, mileageKm: 40000 }), spec, ["low_price"], { median: 18000 });
    expect(sortOffers([young, cheap], "personal")[0].key).toBe("a");
    const young2 = scoreOffer(offer({ key: "b", title: "BMW 3er 330d Touring", priceEur: 19500, year: 2020, mileageKm: 40000 }), spec, ["resale_value"], { median: 18000 });
    const cheap2 = scoreOffer(offer({ key: "a", title: "BMW 3er 330d Touring", priceEur: 15000, year: 2016, mileageKm: 149000 }), spec, ["resale_value"], { median: 18000 });
    expect(sortOffers([cheap2, young2], "personal")[0].key).toBe("b");
    expect(young2.reasons.join(" ")).toMatch(/Wiederverkauf/);
  });
});

describe("eBay-Ergebnisse normalisieren", () => {
  it("übernimmt nur https-Angebote mit ID und Titel", () => {
    const out = mapEbayItems([
      { itemId: "1", title: "iPhone 15 Pro 256GB Akku 92%", price: { value: "520.00", currency: "EUR" }, itemWebUrl: "https://www.ebay.de/itm/1", itemLocation: { postalCode: "10115" } },
      { itemId: "2", title: "x", itemWebUrl: "http://unsicher" },
      { title: "ohne id", itemWebUrl: "https://www.ebay.de/itm/3" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ key: "ebay:1", priceEur: 520, storageGb: 256, postalCode: "10115" });
  });
});

describe("Suche mit Datenquellen", () => {
  let store: LocalStore;
  const fake = (offers: FinderOffer[]): FinderProvider => ({ id: "fake", name: "Testquelle", platform: "Test", supports: () => true, status: async () => ({ available: true }), search: async () => ({ offers, hasMore: false }) });
  beforeEach(() => {
    store = new LocalStore(path.join(mkdtempSync(path.join(tmpdir(), "fi-")), "db.json"));
    (globalThis as unknown as { __kkStore: LocalStore }).__kkStore = store;
    setFinderProvidersForTest(null);
  });

  it("ohne aktive Quelle: keine Angebote, transparente Kennzeichnung und Suchlinks", async () => {
    const r = await runSearch("u1", { ...spec, exclude: [] }, []);
    expect(r.offers).toEqual([]);
    expect(r.providers.find((p) => p.id === "kleinanzeigen")).toMatchObject({ available: false });
    expect(r.providers.find((p) => p.id === "kleinanzeigen")?.externalUrl).toMatch(/^https:\/\/www\.kleinanzeigen\.de\/s-/);
    expect(r.providers.find((p) => p.id === "mobile_de")?.externalUrl).toBeUndefined();
  });

  it("zeigt nur gelieferte Angebote, blendet Ausgeblendetes aus", async () => {
    const a = offer({ key: "fake:a", title: "BMW 3er 330d Touring Automatik", priceEur: 18000 });
    const b = offer({ key: "fake:b", title: "BMW 3er 330d Touring", priceEur: 17000 });
    setFinderProvidersForTest([fake([a, b])]);
    const r = await runSearch("u1", spec, []);
    expect(r.offers.map((o) => o.key).sort()).toEqual(["fake:a", "fake:b"]);
    await setMark("u1", b, "hidden", true);
    const r2 = await runSearch("u1", spec, []);
    expect(r2.offers.map((o) => o.key)).toEqual(["fake:a"]);
    expect(r2.hiddenCount).toBe(1);
  });

  it("Suchauftrag meldet neue Angebote und Preissenkungen ohne Duplikate", async () => {
    const a = offer({ key: "fake:a", title: "BMW 3er 330d Touring Automatik 2017", priceEur: 18000, year: 2017 });
    let offers = [a];
    setFinderProvidersForTest([{ ...fake([]), search: async () => ({ offers, hasMore: false }) }]);
    const s = await saveSearch("u1", { name: "330d", spec, priorities: [], notify: true });
    const job = () => finderRunJobHandler({ job: { input: { searchId: s.id } } } as never);
    await job(); // erster Lauf: nur merken, nicht melden
    expect(await store.countNotificationsSince("u1", "2000-01-01")).toBe(0);
    offers = [a, offer({ key: "fake:c", title: "BMW 3er 330d Touring Automatik 2018", priceEur: 19000, year: 2018 })];
    setFinderProvidersForTest([{ ...fake([]), search: async () => ({ offers, hasMore: false }) }]);
    expect(await job()).toMatchObject({ new: 1, drops: 0 });
    expect(await job()).toMatchObject({ new: 0, drops: 0 }); // keine Doppelmeldung
    offers = [{ ...a, priceEur: 16500 }, offers[1]];
    setFinderProvidersForTest([{ ...fake([]), search: async () => ({ offers, hasMore: false }) }]);
    expect(await job()).toMatchObject({ drops: 1 });
    expect(await store.countNotificationsSince("u1", "2000-01-01")).toBe(2);
  });
});
