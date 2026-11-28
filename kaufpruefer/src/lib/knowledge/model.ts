/**
 * Datenmodell der DEAL-NIVO-Produktwissensdatenbank (Tabellen kn_*).
 *
 * Grundsätze:
 *  - Wissen hängt immer an einem konkreten Produkt (= Modell + Generation) und
 *    optional an einzelnen Varianten (Motor, Speicher, Referenz …).
 *  - Nur Einträge mit Status „approved“ fließen in Kaufberichte ein.
 *  - KI-Vorschläge und Community-Meldungen starten immer ungeprüft.
 *  - Jede Änderung erzeugt einen Eintrag in der Versionshistorie.
 */
import { z } from "zod";
import { CategorySchema } from "../domain/schemas";

export const ENTRY_TYPES = [
  "weakness",
  "defect",
  "maintenance",
  "repair_cost",
  "part_cost",
  "recommendation",
  "inspection_check",
  "fraud_risk",
  "counterfeit_hint",
  "recall",
  "spec_note",
] as const;
export const EntryTypeSchema = z.enum(ENTRY_TYPES);
export type EntryType = z.infer<typeof EntryTypeSchema>;

export const ENTRY_TYPE_LABELS: Record<EntryType, string> = {
  weakness: "Bekannte Schwachstelle",
  defect: "Typischer Defekt",
  maintenance: "Wartung",
  repair_cost: "Reparaturkosten",
  part_cost: "Ersatzteilkosten",
  recommendation: "Kaufempfehlung",
  inspection_check: "Besichtigungspunkt",
  fraud_risk: "Betrugsrisiko",
  counterfeit_hint: "Fälschungsmerkmal",
  recall: "Rückrufaktion",
  spec_note: "Technischer Hinweis",
};

/** Herkunftsklasse – bestimmt das maximale Vertrauensniveau. */
export const SOURCE_CLASSES = ["official", "expert", "community_verified", "community_unverified", "ai_suggestion"] as const;
export const SourceClassSchema = z.enum(SOURCE_CLASSES);
export type SourceClass = z.infer<typeof SourceClassSchema>;
export const SOURCE_CLASS_LABELS: Record<SourceClass, string> = {
  official: "Offiziell dokumentiert",
  expert: "Seriöse Fachquelle",
  community_verified: "Verifizierte Community-Erfahrung",
  community_unverified: "Nicht verifizierter Erfahrungsbericht",
  ai_suggestion: "KI-Vorschlag (ungeprüft)",
};

export const ENTRY_STATUSES = ["pending_review", "approved", "rejected", "outdated"] as const;
export const EntryStatusSchema = z.enum(ENTRY_STATUSES);
export type EntryStatus = z.infer<typeof EntryStatusSchema>;
export const ENTRY_STATUS_LABELS: Record<EntryStatus, string> = {
  pending_review: "Prüfung ausstehend",
  approved: "Freigegeben",
  rejected: "Abgelehnt",
  outdated: "Veraltet",
};

export type Confidence = "high" | "medium" | "low";

export interface KnBrand {
  id: string;
  name: string;
  aliases: string[];
  /** Muttermarke/Hersteller (z. B. Gilera → Piaggio) */
  parentId?: string;
  categories: string[];
  createdAt: string;
}

export interface KnProduct {
  id: string;
  category: string;
  brandId: string;
  /** Modellfamilie, z. B. „3er“, „iPhone 15 Pro“ */
  family: string;
  /** Generation/Baureihe, z. B. „F31“ – leer, wenn das Produkt keine Generationen kennt */
  generation?: string;
  bodyStyle?: string;
  displayName: string;
  aliases: string[];
  productionFrom?: number;
  productionTo?: number;
  modelNumbers: string[];
  region?: string;
  /** Flexible, produktspezifische Eigenschaften */
  specs: Record<string, unknown>;
  /** Normalisierter Schlüssel für Duplikaterkennung (eindeutig) */
  normKey: string;
  /** Wie entstanden: Import, Admin, automatisch aus einer Analyse */
  origin: "import" | "admin" | "auto";
  verified: boolean;
  /** Bei Zusammenführung: Verweis auf das führende Produkt */
  mergedInto?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface KnVariant {
  id: string;
  productId: string;
  /** z. B. „320d“, „256 GB“, „126610LN“, „Slim Disc“ */
  name: string;
  /** Motorcode, Referenz- oder Modellnummer */
  code?: string;
  aliases: string[];
  productionFrom?: number;
  productionTo?: number;
  specs: Record<string, unknown>;
  normKey: string;
  createdAt: string;
}

export interface KnSource {
  id: string;
  title: string;
  url?: string;
  publisher?: string;
  sourceClass: SourceClass;
  publishedAt?: string;
  /** Lizenz-/Nutzungshinweis der Quelle */
  license?: string;
  createdAt: string;
}

export interface KnEntry {
  id: string;
  productId: string;
  /** Betroffene Varianten – leer = gilt für alle Varianten des Produkts */
  variantIds: string[];
  yearFrom?: number;
  yearTo?: number;
  entryType: EntryType;
  title: string;
  detail: string;
  severity: "low" | "medium" | "high";
  checkAdvice?: string;
  costMinEur?: number;
  costMaxEur?: number;
  costNote?: string;
  sourceId?: string;
  sourceClass: SourceClass;
  confidence: Confidence;
  status: EntryStatus;
  version: number;
  /** Normalisierter Titel-Schlüssel je Produkt (Duplikaterkennung) */
  dedupeKey: string;
  publishedAt?: string;
  collectedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  /** Nach dieser Zeit erneut prüfen (veraltete Informationen) */
  reviewDueAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export interface KnEntryHistory {
  id: string;
  entryId: string;
  version: number;
  action: "created" | "updated" | "approved" | "rejected" | "outdated" | "imported";
  snapshot: Partial<KnEntry>;
  actor: string;
  at: string;
}

/* ── Import (CSV/JSON) ───────────────────────────────────────── */

const year = z.coerce.number().int().min(1900).max(2100).optional();
const list = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .transform((v) => (Array.isArray(v) ? v : (v ?? "").split(/[;|]/)).map((s) => s.trim()).filter(Boolean));
const emptyToUndef = (v: unknown) => (v === "" || v === null ? undefined : v);

export const ImportProductSchema = z.object({
  category: CategorySchema,
  brand: z.string().min(1).max(80),
  family: z.string().min(1).max(120),
  generation: z.preprocess(emptyToUndef, z.string().max(40).optional()),
  bodyStyle: z.preprocess(emptyToUndef, z.string().max(40).optional()),
  displayName: z.preprocess(emptyToUndef, z.string().max(160).optional()),
  aliases: list,
  productionFrom: z.preprocess(emptyToUndef, year),
  productionTo: z.preprocess(emptyToUndef, year),
  modelNumbers: list,
  region: z.preprocess(emptyToUndef, z.string().max(40).optional()),
  variants: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        code: z.preprocess(emptyToUndef, z.string().max(40).optional()),
        aliases: list,
        productionFrom: z.preprocess(emptyToUndef, year),
        productionTo: z.preprocess(emptyToUndef, year),
        specs: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .optional(),
  specs: z.record(z.string(), z.unknown()).optional(),
});
export type ImportProduct = z.infer<typeof ImportProductSchema>;

const httpsUrl = z.preprocess(emptyToUndef, z.string().url().refine((u) => /^https:\/\//.test(u), "Nur https-Quellen").optional());

export const ImportEntrySchema = z
  .object({
    /** Produkt über Marke + Familie + Generation referenzieren */
    category: CategorySchema,
    brand: z.string().min(1),
    family: z.string().min(1),
    generation: z.preprocess(emptyToUndef, z.string().optional()),
    /** Variantennamen oder -codes, auf die der Eintrag beschränkt ist */
    variants: list,
    yearFrom: z.preprocess(emptyToUndef, year),
    yearTo: z.preprocess(emptyToUndef, year),
    entryType: EntryTypeSchema,
    title: z.string().min(3).max(200),
    detail: z.string().min(3).max(2000),
    severity: z.enum(["low", "medium", "high"]).default("medium"),
    checkAdvice: z.preprocess(emptyToUndef, z.string().max(500).optional()),
    costMinEur: z.preprocess(emptyToUndef, z.coerce.number().nonnegative().max(1_000_000).optional()),
    costMaxEur: z.preprocess(emptyToUndef, z.coerce.number().nonnegative().max(1_000_000).optional()),
    costNote: z.preprocess(emptyToUndef, z.string().max(300).optional()),
    sourceTitle: z.preprocess(emptyToUndef, z.string().max(200).optional()),
    sourceUrl: httpsUrl,
    sourcePublisher: z.preprocess(emptyToUndef, z.string().max(120).optional()),
    sourceClass: SourceClassSchema.default("expert"),
    publishedAt: z.preprocess(emptyToUndef, z.string().max(30).optional()),
    license: z.preprocess(emptyToUndef, z.string().max(200).optional()),
    confidence: z.enum(["high", "medium", "low"]).default("medium"),
  })
  .refine((e) => e.costMinEur == null || e.costMaxEur == null || e.costMinEur <= e.costMaxEur, { message: "costMinEur > costMaxEur" })
  .refine((e) => e.yearFrom == null || e.yearTo == null || e.yearFrom <= e.yearTo, { message: "yearFrom > yearTo" })
  // Kosten- und Rückrufangaben nur mit Quelle – keine unbelegten Zahlen
  .refine((e) => !(e.costMinEur != null || e.costMaxEur != null || e.entryType === "recall") || !!(e.sourceUrl || e.sourceTitle), {
    message: "Kosten- und Rückrufangaben benötigen eine Quelle",
  })
  .refine((e) => e.sourceClass !== "ai_suggestion", { message: "KI-Vorschläge können nicht importiert werden" });
export type ImportEntry = z.infer<typeof ImportEntrySchema>;
