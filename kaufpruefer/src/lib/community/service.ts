import "server-only";
/**
 * Freiwillige Kaufberichte & KI-Feedback.
 * Datenschutz: keine Verkäuferdaten, Freitext wird geschwärzt, gesonderte
 * Zustimmung, Widerruf/Löschung jederzeit. Community-Daten fließen nie
 * ungeprüft in die Wissensdatenbank.
 */
import { redactPersonalData } from "../chat/redact";
import { featureOn, v5Limits } from "../config/features";
import { rateLimit } from "../http";
import { lookupKnowledge } from "../knowledge/service";
import { sanitizeUntrustedText } from "../security/untrusted";
import { getStore } from "../store";
import { newId, nowIso } from "../utils";
import { aggregateReports, type CommunityStats } from "./aggregate";
import { CONSENT_VERSION, DEFECT_OPTIONS, type AiFeedback, type CommunityReport, type CommunityReportInput, type FeedbackInput } from "./schemas";

export class CommunityError extends Error {
  constructor(
    public code: string,
    msg: string,
  ) {
    super(msg);
  }
}

const clean = (s?: string, max = 300) => (s ? redactPersonalData(sanitizeUntrustedText(s, max)).text.trim() || undefined : undefined);

/** Plausibilitäts- und Spamprüfung (markiert, löscht nichts). */
export function plausibilityFlags(r: Pick<CommunityReport, "bought" | "paidEur" | "askingEur" | "repairCostEur" | "defectsNote" | "repairsNeeded">, recentByUser: number): string[] {
  const f: string[] = [];
  if (r.bought && r.paidEur != null && r.askingEur != null) {
    if (r.paidEur < r.askingEur * 0.3) f.push("price_far_below_asking");
    if (r.paidEur > r.askingEur * 1.5) f.push("price_far_above_asking");
  }
  if (r.repairCostEur != null && r.paidEur != null && r.repairCostEur > r.paidEur * 2) f.push("repair_cost_implausible");
  const text = `${r.defectsNote ?? ""} ${r.repairsNeeded ?? ""}`;
  if (/https?:\/\/|www\./i.test(text)) f.push("contains_link");
  if (/(.)\1{6,}/.test(text) || (text.length > 30 && text === text.toUpperCase() && /[A-Z]/.test(text))) f.push("spam_pattern");
  if (/\[(?:E-Mail|Telefon|IBAN|Adresse)[^\]]*\]/i.test(text)) f.push("personal_data_removed");
  if (recentByUser >= 5) f.push("high_velocity");
  return f;
}

async function ensureOn() {
  if (!(await featureOn("community"))) throw new CommunityError("disabled", "Community-Funktionen sind derzeit nicht aktiv.");
}

export async function getMyReport(userId: string, analysisId: string) {
  const store = getStore();
  const [r] = await store.tList<CommunityReport>("community_reports", { eq: { userId, analysisId }, limit: 1 });
  const [fb] = await store.tList<AiFeedback>("ai_feedback", { eq: { userId, analysisId }, limit: 1 });
  return { report: r ?? null, feedback: fb ?? null };
}

export async function submitReport(userId: string, analysisId: string, input: CommunityReportInput, feedback?: FeedbackInput) {
  await ensureOn();
  const rl = await rateLimit(`community:${userId}`, 86400, 20);
  if (!rl.allowed) throw new CommunityError("rate_limited", "Zu viele Berichte heute.");
  const store = getStore();
  const a = await store.getAnalysis(analysisId, userId);
  if (!a?.report) throw new CommunityError("not_found", "Kaufbericht nicht gefunden");
  const listing = a.report.listing;
  const allowed = new Set(DEFECT_OPTIONS[listing.category] ?? DEFECT_OPTIONS.other);
  // Produkt/Variante nur bei sicherer Zuordnung verknüpfen
  const k = await lookupKnowledge(listing).catch(() => null);
  const productId = k && (k.match.productMatch === "exact" || k.match.productMatch === "inferred") ? k.match.productId : undefined;
  let variantId: string | undefined;
  if (productId && k?.match.variantName && (k.match.variantMatch === "exact" || k.match.variantMatch === "inferred")) {
    const vs = await store.tList<{ id: string; name: string; code?: string }>("kn_variants", { eq: { productId } });
    variantId = vs.find((v) => `${v.name}${v.code ? ` (${v.code})` : ""}` === k.match.variantName)?.id;
  }
  const since = new Date(Date.now() - 864e5).toISOString();
  const recent = (await store.tList<CommunityReport>("community_reports", { eq: { userId }, gte: { createdAt: since } })).length;
  const base = {
    category: listing.category,
    productId,
    variantId,
    consentAt: nowIso(),
    consentVersion: CONSENT_VERSION,
    shareCommunity: input.shareCommunity,
    bought: input.bought,
    paidEur: input.bought ? input.paidEur : undefined,
    askingEur: listing.priceEur || undefined,
    conditionRating: input.conditionRating,
    matchedListing: input.matchedListing,
    defects: input.defects.filter((d) => allowed.has(d)),
    defectsNote: clean(input.defectsNote),
    repairsNeeded: clean(input.repairsNeeded),
    repairCostEur: input.repairCostEur,
    assessmentConfirmed: input.assessmentConfirmed,
    satisfaction: input.satisfaction,
  };
  const flags = plausibilityFlags(base, recent);
  const trust: CommunityReport["trust"] = flags.some((f) => ["spam_pattern", "contains_link", "high_velocity", "repair_cost_implausible"].includes(f)) ? "low" : "normal";
  const [existing] = await store.tList<CommunityReport>("community_reports", { eq: { userId, analysisId }, limit: 1 });
  const report = existing
    ? await store.tUpdate<CommunityReport>("community_reports", existing.id, { ...base, flags, trust, status: "pending", updatedAt: nowIso() }, { userId })
    : await store.tInsert<CommunityReport>("community_reports", { id: newId("cmr"), userId, analysisId, ...base, flags, trust, status: flags.includes("spam_pattern") ? "spam" : "pending", createdAt: nowIso() });
  if (feedback) await submitFeedback(userId, analysisId, feedback);
  await store.countEvent("community_report").catch(() => undefined);
  return report;
}

export async function submitFeedback(userId: string, analysisId: string, input: FeedbackInput) {
  await ensureOn();
  const store = getStore();
  const a = await store.getAnalysis(analysisId, userId);
  if (!a?.report) throw new CommunityError("not_found", "Kaufbericht nicht gefunden");
  // Nur Titel, die tatsächlich im Bericht vorkommen
  const known = new Set([...a.report.product.weaknesses.map((w) => w.title), ...a.report.risks.map((r) => r.title), ...a.report.product.imageFindings.map((f) => f.title)]);
  const data = {
    helpful: input.helpful.filter((t) => known.has(t)),
    wrong: input.wrong.filter((t) => known.has(t)),
    missed: clean(input.missed, 500),
    priceAccuracy: input.priceAccuracy,
    comment: clean(input.comment, 500),
  };
  const [existing] = await store.tList<AiFeedback>("ai_feedback", { eq: { userId, analysisId }, limit: 1 });
  if (existing) return store.tUpdate<AiFeedback>("ai_feedback", existing.id, data, { userId });
  return store.tInsert<AiFeedback>("ai_feedback", { id: newId("aif"), userId, analysisId, ...data, createdAt: nowIso() });
}

/** Widerruf: eigene Berichte (und Feedback) löschen – für einen Bericht oder alle. */
export async function deleteMyCommunityData(userId: string, analysisId?: string) {
  const store = getStore();
  const n = await store.tDelete("community_reports", analysisId ? { userId, analysisId } : { userId });
  const m = await store.tDelete("ai_feedback", analysisId ? { userId, analysisId } : { userId });
  return n + m;
}

/** Aggregierte, anonyme Statistik für ein Produkt (bzw. eine Variante). */
export async function communityStatsFor(productId: string, variantId?: string): Promise<CommunityStats | null> {
  if (!(await featureOn("community"))) return null;
  const lim = await v5Limits();
  const rows = await getStore().tList<CommunityReport>("community_reports", { eq: variantId ? { productId, variantId, status: "approved" } : { productId, status: "approved" }, limit: 5000 });
  return aggregateReports(rows, lim.communityMinReports);
}

/* ── Admin ───────────────────────────────────────────────────── */
export async function moderateReport(id: string, status: CommunityReport["status"], actor: string, trust?: CommunityReport["trust"]) {
  return getStore().tUpdate<CommunityReport>("community_reports", id, { status, ...(trust ? { trust } : {}), moderatedBy: actor, moderatedAt: nowIso() });
}

export async function feedbackSummary() {
  const rows = await getStore().tList<AiFeedback>("ai_feedback", { order: { field: "createdAt", asc: false }, limit: 2000 });
  const count = (xs: string[]) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  };
  return {
    total: rows.length,
    price: { accurate: rows.filter((r) => r.priceAccuracy === "accurate").length, too_high: rows.filter((r) => r.priceAccuracy === "too_high").length, too_low: rows.filter((r) => r.priceAccuracy === "too_low").length, unsure: rows.filter((r) => r.priceAccuracy === "unsure").length },
    helpful: count(rows.flatMap((r) => r.helpful)),
    wrong: count(rows.flatMap((r) => r.wrong)),
    missed: rows.filter((r) => r.missed).slice(0, 30).map((r) => ({ text: r.missed!, at: r.createdAt })),
  };
}
