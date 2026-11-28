import "server-only";
import { getStore } from "../store";
import type { AppConfig } from "../store/types";

export type FeatureKey = keyof NonNullable<AppConfig["features"]>;

/** Standardwerte: Community bleibt aus, bis der Betreiber sie freischaltet. */
export const FEATURE_DEFAULTS: Record<FeatureKey, boolean> = {
  knowledge: true,
  knowledgeProposals: true,
  finder: true,
  negotiation: true,
  community: false,
};

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  knowledge: "Wissensdatenbank in Kaufberichten",
  knowledgeProposals: "KI-Wissensvorschläge sammeln (ungeprüft, zur Freigabe)",
  finder: "Deal Finder",
  negotiation: "Verhandlungsassistent",
  community: "Community-Kaufberichte & Statistiken",
};

export async function featureOn(key: FeatureKey): Promise<boolean> {
  const cfg = await getStore().getConfig();
  return cfg.features?.[key] ?? FEATURE_DEFAULTS[key];
}

export const V5_DEFAULTS: Required<NonNullable<AppConfig["v5"]>> = {
  finderSearchesPerDay: 40,
  finderAiParsesPerDay: 15,
  finderSavedSearchesPerUser: 10,
  finderRunIntervalHours: 12,
  negotiationDrafts: 12,
  negotiationReplies: 12,
  negotiationUploads: 6,
  negotiationAiCalls: 30,
  negotiationMaxUsd: 0.4,
  communityMinReports: 5,
};

export async function v5Limits() {
  const cfg = await getStore().getConfig();
  return { ...V5_DEFAULTS, ...Object.fromEntries(Object.entries(cfg.v5 ?? {}).filter(([, v]) => v != null)) } as typeof V5_DEFAULTS;
}
