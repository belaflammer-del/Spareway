import { z } from "zod";

export const CONSENT_VERSION = "2026-11-community-v1";

/** Feste Mängelliste je Kategorie (keine Freitext-Pflicht, weniger personenbezogene Daten). */
export const DEFECT_OPTIONS: Record<string, string[]> = {
  vehicle: ["Motor", "Getriebe", "Kupplung", "Bremsen", "Fahrwerk", "Elektronik", "Rost", "Unfallspuren", "Klimaanlage", "Abgasanlage", "Innenraum", "Reifen"],
  electronics: ["Akku", "Display", "Ladeanschluss", "Kamera", "Lautsprecher/Mikrofon", "Gehäuse", "Tasten", "Software/Sperre", "Face ID/Touch ID"],
  watches_jewelry: ["Uhrwerk/Gang", "Glas", "Gehäuse", "Armband", "Krone/Dichtigkeit", "Papiere/Box", "Echtheit fraglich"],
  fashion: ["Verschleiß", "Flecken", "Nähte", "Reißverschluss", "Größe abweichend", "Echtheit fraglich"],
  gaming_collectibles: ["Laufwerk", "Überhitzung/Lüfter", "Controller-Drift", "Anschlüsse", "Gehäuse", "Echtheit fraglich"],
  other: ["Funktion", "Optik", "Zubehör fehlt", "Abweichung zur Beschreibung"],
};

export const CommunityReportInputSchema = z.object({
  /** Pflicht: Zustimmung zur Speicherung dieses Berichts */
  consent: z.literal(true),
  /** Optional: anonymisierte Verwendung für Community-Statistiken */
  shareCommunity: z.boolean().default(false),
  bought: z.boolean(),
  paidEur: z.number().positive().max(10_000_000).optional(),
  conditionRating: z.number().int().min(1).max(5).optional(),
  matchedListing: z.enum(["yes", "partly", "no"]).optional(),
  defects: z.array(z.string().max(40)).max(12).default([]),
  defectsNote: z.string().max(300).optional(),
  repairsNeeded: z.string().max(300).optional(),
  repairCostEur: z.number().nonnegative().max(1_000_000).optional(),
  assessmentConfirmed: z.enum(["yes", "partly", "no"]).optional(),
  satisfaction: z.number().int().min(1).max(5).optional(),
});
export type CommunityReportInput = z.infer<typeof CommunityReportInputSchema>;

export const FeedbackInputSchema = z.object({
  /** Titel der Hinweise aus dem Bericht, die geholfen haben bzw. nicht zutrafen */
  helpful: z.array(z.string().max(200)).max(20).default([]),
  wrong: z.array(z.string().max(200)).max(20).default([]),
  missed: z.string().max(500).optional(),
  priceAccuracy: z.enum(["accurate", "too_high", "too_low", "unsure"]).optional(),
  comment: z.string().max(500).optional(),
});
export type FeedbackInput = z.infer<typeof FeedbackInputSchema>;

export interface CommunityReport {
  id: string;
  userId: string;
  analysisId?: string;
  productId?: string;
  variantId?: string;
  category: string;
  consentAt: string;
  consentVersion: string;
  shareCommunity: boolean;
  status: "pending" | "approved" | "rejected" | "spam";
  trust: "low" | "normal" | "high";
  bought: boolean;
  paidEur?: number;
  askingEur?: number;
  conditionRating?: number;
  matchedListing?: "yes" | "partly" | "no";
  defects: string[];
  defectsNote?: string;
  repairsNeeded?: string;
  repairCostEur?: number;
  assessmentConfirmed?: "yes" | "partly" | "no";
  satisfaction?: number;
  flags: string[];
  moderatedBy?: string;
  moderatedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AiFeedback {
  id: string;
  userId: string;
  analysisId: string;
  helpful: string[];
  wrong: string[];
  missed?: string;
  priceAccuracy?: "accurate" | "too_high" | "too_low" | "unsure";
  comment?: string;
  createdAt: string;
}
