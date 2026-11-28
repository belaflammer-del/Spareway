/**
 * Anonymisierte Auswertung freiwilliger Kaufberichte.
 * - nur freigegebene Berichte mit Zustimmung zur Community-Nutzung
 * - je Nutzer zählt höchstens ein Bericht (der neueste) → keine Mehrfach-Beeinflussung
 * - Ausreißer werden per IQR-Regel entfernt, Aussagen erst ab Mindestanzahl
 */
import type { CommunityReport } from "./schemas";

export interface CommunityStats {
  sufficient: boolean;
  sampleSize: number;
  minReports: number;
  quality: "low" | "medium" | "good";
  paid?: { median: number; p25: number; p75: number; n: number };
  repairCost?: { p25: number; p75: number; n: number };
  satisfactionAvg?: number;
  confirmedShare?: number;
  listingMatchShare?: number;
  commonDefects: { defect: string; share: number; n: number }[];
}

function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function withoutOutliers(xs: number[]): number[] {
  if (xs.length < 4) return [...xs].sort((a, b) => a - b);
  const s = [...xs].sort((a, b) => a - b);
  const q1 = quantile(s, 0.25);
  const q3 = quantile(s, 0.75);
  const iqr = q3 - q1;
  return s.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
}

export function aggregateReports(all: CommunityReport[], minReports: number): CommunityStats {
  const usable = all.filter((r) => r.status === "approved" && r.shareCommunity && r.trust !== "low");
  // je Nutzer nur der neueste Bericht
  const byUser = new Map<string, CommunityReport>();
  for (const r of usable.sort((a, b) => b.createdAt.localeCompare(a.createdAt))) if (!byUser.has(r.userId)) byUser.set(r.userId, r);
  const rs = [...byUser.values()];
  const n = rs.length;
  const stats: CommunityStats = { sufficient: n >= minReports, sampleSize: n, minReports, quality: n >= minReports * 4 ? "good" : n >= minReports * 2 ? "medium" : "low", commonDefects: [] };
  if (!stats.sufficient) return stats;

  const paid = withoutOutliers(rs.filter((r) => r.bought && r.paidEur != null).map((r) => r.paidEur!));
  if (paid.length >= minReports) stats.paid = { median: Math.round(quantile(paid, 0.5)), p25: Math.round(quantile(paid, 0.25)), p75: Math.round(quantile(paid, 0.75)), n: paid.length };
  const rc = withoutOutliers(rs.filter((r) => r.repairCostEur != null && r.repairCostEur > 0).map((r) => r.repairCostEur!));
  if (rc.length >= minReports) stats.repairCost = { p25: Math.round(quantile(rc, 0.25)), p75: Math.round(quantile(rc, 0.75)), n: rc.length };
  const sat = rs.filter((r) => r.satisfaction != null);
  if (sat.length >= minReports) stats.satisfactionAvg = Math.round((sat.reduce((s, r) => s + r.satisfaction!, 0) / sat.length) * 10) / 10;
  const conf = rs.filter((r) => r.assessmentConfirmed);
  if (conf.length >= minReports) stats.confirmedShare = Math.round((conf.filter((r) => r.assessmentConfirmed === "yes").length / conf.length) * 100);
  const match = rs.filter((r) => r.matchedListing);
  if (match.length >= minReports) stats.listingMatchShare = Math.round((match.filter((r) => r.matchedListing === "yes").length / match.length) * 100);
  const counts = new Map<string, number>();
  for (const r of rs) for (const d of new Set(r.defects)) counts.set(d, (counts.get(d) ?? 0) + 1);
  stats.commonDefects = [...counts.entries()]
    .filter(([, c]) => c >= Math.max(2, Math.ceil(minReports / 2)))
    .map(([defect, c]) => ({ defect, n: c, share: Math.round((c / n) * 100) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);
  return stats;
}
