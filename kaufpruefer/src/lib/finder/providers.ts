import "server-only";
/**
 * Deal-Finder-Datenquellen. Ausschließlich autorisierte Zugänge:
 *  - eBay Browse API (offizielle Schnittstelle, benötigt EBAY_CLIENT_ID/SECRET)
 *  - Lizenzierter Angebots-Feed (FINDER_FEED_URL/KEY, Vertragsformat siehe docs/V5.md)
 * Für Plattformen ohne zulässigen Datenzugang gibt es KEINE Angebote – höchstens
 * einen Link zur Suche auf der Plattform selbst, wenn er zuverlässig erzeugbar ist.
 */
import { z } from "zod";
import { env } from "../config/env";
import { providerEnabled } from "../config/providers";
import type { Category } from "../domain/schemas";
import { getEbayToken } from "../market/ebay";
import { nowIso } from "../utils";
import { extractFromTitle } from "./extract";
import { searchTerms } from "./parse";
import type { FinderOffer, SearchSpec } from "./schemas";

export interface ProviderStatus {
  id: string;
  name: string;
  platform: string;
  available: boolean;
  reason?: string;
  externalUrl?: string;
}

export interface FinderProvider {
  id: string;
  name: string;
  platform: string;
  supports(c: Category): boolean;
  status(): Promise<{ available: boolean; reason?: string }>;
  search(spec: SearchSpec, page: number): Promise<{ offers: FinderOffer[]; hasMore: boolean }>;
  /** Link zur Suche auf der Plattform – nur wenn zuverlässig erzeugbar */
  externalLink?(spec: SearchSpec): string | null;
}

const https = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);
const PAGE = 50;

/* ── eBay (offizielle Browse API) ─────────────────────────────── */
interface EbayItem {
  itemId?: string;
  title?: string;
  price?: { value?: string; currency?: string };
  condition?: string;
  itemWebUrl?: string;
  image?: { imageUrl?: string };
  thumbnailImages?: { imageUrl?: string }[];
  itemLocation?: { postalCode?: string; city?: string; country?: string };
  itemCreationDate?: string;
  buyingOptions?: string[];
}

export function mapEbayItems(items: EbayItem[], at = nowIso()): FinderOffer[] {
  const out: FinderOffer[] = [];
  for (const it of items) {
    const url = https(it.itemWebUrl);
    if (!url || !it.title || !it.itemId) continue;
    const price = it.price?.currency === "EUR" ? Number(it.price.value) : undefined;
    const ex = extractFromTitle(it.title);
    const attributes: Record<string, string> = {};
    if (it.buyingOptions?.includes("BEST_OFFER")) attributes["Preisvorschlag"] = "möglich";
    if (it.buyingOptions?.includes("AUCTION")) attributes["Format"] = "Auktion";
    out.push({
      key: `ebay:${it.itemId}`,
      provider: "ebay_browse",
      platform: "eBay",
      title: it.title.slice(0, 200),
      priceEur: Number.isFinite(price) ? price : undefined,
      url,
      imageUrl: https(it.image?.imageUrl ?? it.thumbnailImages?.[0]?.imageUrl),
      condition: it.condition,
      location: [it.itemLocation?.postalCode && `PLZ ${it.itemLocation.postalCode}`, it.itemLocation?.city, it.itemLocation?.country !== "DE" ? it.itemLocation?.country : undefined].filter(Boolean).join(" ") || undefined,
      postalCode: it.itemLocation?.postalCode,
      listedAt: it.itemCreationDate,
      fetchedAt: at,
      attributes,
      ...ex,
    });
  }
  return out;
}

export class EbayFinderProvider implements FinderProvider {
  id = "ebay_browse";
  name = "eBay (offizielle Browse API)";
  platform = "eBay";
  constructor(private f: typeof fetch = fetch) {}
  supports() {
    return true;
  }
  async status() {
    if (!(env.ebay.clientId && env.ebay.clientSecret)) return { available: false, reason: "eBay-API-Zugang nicht eingerichtet (EBAY_CLIENT_ID/EBAY_CLIENT_SECRET)" };
    if (!(await providerEnabled("ebay_api"))) return { available: false, reason: "Im Admin-Bereich deaktiviert" };
    return { available: true };
  }
  async search(spec: SearchSpec, page: number) {
    const q = searchTerms(spec);
    if (q.length < 2) return { offers: [], hasMore: false };
    const token = await getEbayToken(env.ebay, this.f);
    const filters = ["priceCurrency:EUR", "itemLocationCountry:DE", "buyingOptions:{FIXED_PRICE|BEST_OFFER}"];
    if (spec.priceMinEur != null || spec.priceMaxEur != null) filters.push(`price:[${spec.priceMinEur ?? ""}..${spec.priceMaxEur ?? ""}]`);
    if (spec.condition === "used") filters.push("conditions:{USED}");
    if (spec.condition === "new") filters.push("conditions:{NEW}");
    const params = new URLSearchParams({ q, limit: String(PAGE), offset: String(page * PAGE), filter: filters.join(",") });
    const res = await this.f(`https://api.ebay.com/buy/browse/v1/item_summary/search?${params}`, {
      headers: { Authorization: `Bearer ${token}`, "X-EBAY-C-MARKETPLACE-ID": env.ebay.marketplaceId },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 429) throw Object.assign(new Error("eBay: Abfragelimit erreicht – bitte später erneut versuchen"), { code: "provider_rate_limited" });
    if (!res.ok) throw new Error(`eBay-Suche fehlgeschlagen (${res.status})`);
    const j = (await res.json()) as { itemSummaries?: EbayItem[]; total?: number };
    return { offers: mapEbayItems(j.itemSummaries ?? []), hasMore: (j.total ?? 0) > (page + 1) * PAGE };
  }
  externalLink(spec: SearchSpec) {
    const q = searchTerms(spec);
    if (!q) return null;
    const p = new URLSearchParams({ _nkw: q });
    if (spec.priceMinEur != null) p.set("_udlo", String(spec.priceMinEur));
    if (spec.priceMaxEur != null) p.set("_udhi", String(spec.priceMaxEur));
    return `https://www.ebay.de/sch/i.html?${p}`;
  }
}

/* ── Lizenzierter Angebots-Feed (Vertragsformat in docs/V5.md) ── */
const FeedSchema = z.object({
  provider: z.string().max(80),
  offers: z
    .array(
      z.object({
        id: z.string().max(120),
        platform: z.string().max(40),
        title: z.string().max(300),
        priceEur: z.number().nonnegative().optional(),
        url: z.string().url(),
        imageUrl: z.string().url().optional(),
        condition: z.string().max(60).optional(),
        location: z.string().max(80).optional(),
        postalCode: z.string().max(10).optional(),
        listedAt: z.string().optional(),
        distanceKm: z.number().nonnegative().optional(),
        attributes: z.record(z.string(), z.string()).optional(),
        year: z.number().int().optional(),
        mileageKm: z.number().nonnegative().optional(),
      }),
    )
    .max(200),
  hasMore: z.boolean().optional(),
});

export class LicensedFeedProvider implements FinderProvider {
  id = "licensed_feed";
  name: string;
  platform = "Lizenzierter Anbieter";
  constructor(
    private cfg = { url: process.env.FINDER_FEED_URL?.trim(), key: process.env.FINDER_FEED_KEY?.trim(), name: process.env.FINDER_FEED_NAME?.trim() },
    private f: typeof fetch = fetch,
  ) {
    this.name = this.cfg.name || "Lizenzierter Angebotsanbieter";
  }
  supports() {
    return true;
  }
  async status() {
    return this.cfg.url && this.cfg.key ? { available: true } : { available: false, reason: "Kein lizenzierter Anbieter angebunden (FINDER_FEED_URL/FINDER_FEED_KEY)" };
  }
  async search(spec: SearchSpec, page: number) {
    const res = await this.f(this.cfg.url!, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.cfg.key}` },
      body: JSON.stringify({ spec, page, pageSize: PAGE }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Angebotsanbieter antwortet mit ${res.status}`);
    const j = FeedSchema.parse(await res.json());
    const at = nowIso();
    return {
      offers: j.offers
        .filter((o) => /^https:\/\//.test(o.url))
        .map((o) => ({ ...extractFromTitle(o.title), ...o, key: `feed:${o.id}`, provider: this.id, url: o.url, imageUrl: https(o.imageUrl), fetchedAt: at, attributes: o.attributes ?? {} })),
      hasMore: !!j.hasMore,
    };
  }
}

/* ── Plattformen ohne zulässigen Datenzugang ─────────────────── */
class UnavailableProvider implements FinderProvider {
  constructor(
    public id: string,
    public name: string,
    public platform: string,
    private reason: string,
    private cats: Category[] | "all",
    private link?: (spec: SearchSpec) => string | null,
  ) {}
  supports(c: Category) {
    return this.cats === "all" || this.cats.includes(c);
  }
  async status() {
    return { available: false, reason: this.reason };
  }
  async search(): Promise<{ offers: FinderOffer[]; hasMore: boolean }> {
    return { offers: [], hasMore: false };
  }
  externalLink(spec: SearchSpec) {
    return this.link?.(spec) ?? null;
  }
}

const slug = (s: string) =>
  encodeURIComponent(
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, ""),
  );

export function allProviders(): FinderProvider[] {
  return [
    new EbayFinderProvider(),
    new LicensedFeedProvider(),
    new UnavailableProvider("kleinanzeigen", "Kleinanzeigen", "Kleinanzeigen", "Keine öffentliche Such-Schnittstelle – Partnerzugang erforderlich", "all", (s) => {
      const q = searchTerms(s);
      return q ? `https://www.kleinanzeigen.de/s-${slug(q)}/k0` : null;
    }),
    new UnavailableProvider("mobile_de", "mobile.de", "mobile.de", "Such-API nur für Vertragspartner", ["vehicle"]),
    new UnavailableProvider("autoscout24", "AutoScout24", "AutoScout24", "Such-API nur für Vertragspartner", ["vehicle"]),
    new UnavailableProvider("vinted", "Vinted", "Vinted", "Keine öffentliche Such-Schnittstelle", ["fashion", "other"], (s) => {
      const q = searchTerms(s);
      return q ? `https://www.vinted.de/catalog?search_text=${encodeURIComponent(q)}` : null;
    }),
  ];
}

export async function providerStatuses(spec: SearchSpec, providers = allProviders()): Promise<ProviderStatus[]> {
  return Promise.all(
    providers
      .filter((p) => p.supports(spec.category))
      .map(async (p) => {
        const s = await p.status();
        return { id: p.id, name: p.name, platform: p.platform, available: s.available, reason: s.reason, externalUrl: p.externalLink?.(spec) ?? undefined };
      }),
  );
}

