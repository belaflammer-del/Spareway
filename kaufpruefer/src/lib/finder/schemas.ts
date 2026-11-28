import { z } from "zod";
import { CategorySchema } from "../domain/schemas";

export const PRIORITIES = ["low_price", "reliability", "condition", "low_running_costs", "performance", "resale_value", "low_risk"] as const;
export const PrioritySchema = z.enum(PRIORITIES);
export type Priority = z.infer<typeof PrioritySchema>;
export const PRIORITY_LABELS: Record<Priority, string> = {
  low_price: "Niedriger Preis",
  reliability: "Zuverlässigkeit",
  condition: "Guter Zustand",
  low_running_costs: "Niedrige Folgekosten",
  performance: "Hohe Leistung",
  resale_value: "Wiederverkaufswert",
  low_risk: "Geringes Kaufrisiko",
};

const optNum = (max: number) => z.number().nonnegative().max(max).optional();

/** Strukturierte Suchparameter – vom Nutzer jederzeit bearbeitbar. */
export const SearchSpecSchema = z.object({
  category: CategorySchema.default("other"),
  brand: z.string().max(60).optional(),
  model: z.string().max(80).optional(),
  variant: z.string().max(80).optional(),
  priceMinEur: optNum(10_000_000),
  priceMaxEur: optNum(10_000_000),
  condition: z.enum(["any", "used", "new"]).default("any"),
  postalCode: z.string().regex(/^\d{5}$/).optional(),
  radiusKm: z.number().int().min(1).max(1000).optional(),
  yearMin: z.number().int().min(1900).max(2100).optional(),
  yearMax: z.number().int().min(1900).max(2100).optional(),
  mileageMaxKm: optNum(2_000_000),
  storageMinGb: optNum(16_384),
  batteryMinPct: z.number().min(0).max(100).optional(),
  transmission: z.enum(["automatic", "manual"]).optional(),
  fuel: z.enum(["diesel", "petrol", "electric", "hybrid"]).optional(),
  powerMinKw: optNum(2000),
  color: z.string().max(30).optional(),
  size: z.string().max(20).optional(),
  /** Begriffe, die vorkommen sollen */
  mustHave: z.array(z.string().max(40)).max(10).default([]),
  /** Begriffe, die nicht vorkommen dürfen */
  exclude: z.array(z.string().max(40)).max(10).default([]),
  /** Freitext-Rest, der nicht strukturiert werden konnte */
  keywords: z.string().max(120).optional(),
});
export type SearchSpec = z.infer<typeof SearchSpecSchema>;

export interface FinderOffer {
  /** provider:id – stabil für Merken/Ausblenden/Benachrichtigungen */
  key: string;
  provider: string;
  platform: string;
  title: string;
  priceEur?: number;
  url: string;
  imageUrl?: string;
  condition?: string;
  location?: string;
  postalCode?: string;
  listedAt?: string;
  fetchedAt: string;
  attributes: Record<string, string>;
  year?: number;
  mileageKm?: number;
  storageGb?: number;
  powerKw?: number;
  distanceKm?: number;
}

export interface ScoredOffer extends FinderOffer {
  match: number;
  /** Vorläufige, regelbasierte Einschätzung (kein Kaufcheck) – null bei zu wenigen Daten */
  pre: number | null;
  preLabel: "good" | "check" | "caution" | "insufficient";
  rank: number;
  met: string[];
  unmet: string[];
  unknown: string[];
  flags: string[];
  reasons: string[];
}
