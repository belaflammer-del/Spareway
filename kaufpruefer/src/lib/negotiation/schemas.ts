import { z } from "zod";

export const STYLES = ["friendly", "casual", "factual", "direct", "confident", "short"] as const;
export const StyleSchema = z.enum(STYLES);
export type Style = z.infer<typeof StyleSchema>;
export const STYLE_LABELS: Record<Style, string> = {
  friendly: "Freundlich",
  casual: "Locker",
  factual: "Sachlich",
  direct: "Direkt",
  confident: "Selbstbewusst",
  short: "Kurz und knapp",
};

export const ArgSchema = z.object({
  id: z.string(),
  text: z.string(),
  /** Herkunft des Arguments */
  basis: z.enum(["market", "costs", "inspection", "image", "listing_gap", "knowledge", "price_history", "chat"]),
  source: z.string(),
  amountEur: z.number().optional(),
});
export type Arg = z.infer<typeof ArgSchema>;

export const StrategySchema = z.object({
  askingEur: z.number().optional(),
  market: z.object({ medianEur: z.number(), lowEur: z.number(), highEur: z.number(), used: z.number().int() }).optional(),
  documentedCostsEur: z.number().optional(),
  target: z.object({ low: z.number(), high: z.number() }).optional(),
  openingEur: z.number().optional(),
  /** Persönliche Obergrenze – nur für den Nutzer, wird nie in Nachrichten genannt */
  ceilingEur: z.number().optional(),
  ceilingSource: z.enum(["default", "user"]),
  /** data = auf Marktdaten/Belegen; assumption = nur gekennzeichnete Annahme; none = keine Zahl ableitbar */
  basis: z.enum(["data", "assumption", "none"]),
  explanation: z.string(),
  assumptions: z.array(z.string()),
  args: z.array(ArgSchema),
  questions: z.array(z.string()),
  safety: z.array(z.string()),
});
export type Strategy = z.infer<typeof StrategySchema>;

export const ReplyAnalysisSchema = z.object({
  counterOfferEur: z.number().optional(),
  position: z.enum(["rejects", "counter", "accepts", "other_buyers", "quick_deal", "new_defects", "deposit", "question", "unclear"]),
  newInfo: z.array(z.string()),
  contradictions: z.array(z.string()),
  safetyFlags: z.array(z.string()),
  advice: z.enum(["continue", "accept", "pause", "walk_away", "clarify"]),
  reasoning: z.string(),
  basis: z.enum(["rule", "ai"]),
});
export type ReplyAnalysis = z.infer<typeof ReplyAnalysisSchema>;

export const NegMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["me", "seller"]),
  text: z.string(),
  at: z.string(),
  source: z.enum(["typed", "screenshot", "suggestion"]),
  style: StyleSchema.optional(),
  usedArgIds: z.array(z.string()).default([]),
  analysis: ReplyAnalysisSchema.optional(),
});
export type NegMessage = z.infer<typeof NegMessageSchema>;

export const NegotiationDataSchema = z.object({
  strategy: StrategySchema,
  style: StyleSchema,
  messages: z.array(NegMessageSchema),
  /** Vorschläge (vom Nutzer kopierbar, nie automatisch versendet) */
  drafts: z.array(z.object({ id: z.string(), text: z.string(), style: StyleSchema, at: z.string(), basis: z.enum(["template", "ai"]), usedArgIds: z.array(z.string()), forMessageId: z.string().optional() })),
  usage: z.object({ drafts: z.number().int(), replies: z.number().int(), uploads: z.number().int(), aiCalls: z.number().int(), costUsd: z.number() }),
  updatedAt: z.string(),
});
export type NegotiationData = z.infer<typeof NegotiationDataSchema>;

export const SCENARIOS = ["rejects", "counter", "other_buyers", "quick_pickup", "new_defects", "deposit"] as const;
export type Scenario = (typeof SCENARIOS)[number];
export const SCENARIO_LABELS: Record<Scenario, string> = {
  rejects: "Verkäufer lehnt ab",
  counter: "Verkäufer macht ein Gegenangebot",
  other_buyers: "„Es gibt noch andere Interessenten“",
  quick_pickup: "Niedrigerer Preis bei schneller Abholung",
  new_defects: "Verkäufer erwähnt neue Mängel",
  deposit: "Verkäufer fordert eine Anzahlung",
};
