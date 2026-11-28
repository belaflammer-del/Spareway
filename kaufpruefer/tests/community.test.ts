import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { aggregateReports, withoutOutliers } from "@/lib/community/aggregate";
import type { CommunityReport } from "@/lib/community/schemas";
import { CommunityReportInputSchema } from "@/lib/community/schemas";
import { deleteMyCommunityData, getMyReport, moderateReport, plausibilityFlags, submitReport } from "@/lib/community/service";
import { getDemoReport } from "@/lib/demo";
import type { AnalysisReport } from "@/lib/domain/schemas";
import { LocalStore } from "@/lib/store/local";
import type { AnalysisRecord } from "@/lib/store/types";

const R = (x: Partial<CommunityReport>): CommunityReport => ({
  id: Math.random().toString(36), userId: "u", category: "vehicle", consentAt: "", consentVersion: "v", shareCommunity: true, status: "approved", trust: "normal",
  bought: true, defects: [], flags: [], createdAt: "2026-11-01", ...x,
});

describe("Aggregation", () => {
  it("keine Aussagen unter der Mindestanzahl", () => {
    const s = aggregateReports([R({ userId: "a", paidEur: 100 }), R({ userId: "b", paidEur: 120 })], 5);
    expect(s).toMatchObject({ sufficient: false, sampleSize: 2 });
    expect(s.paid).toBeUndefined();
  });
  it("ein Nutzer zählt nur einmal – Mehrfachmeldungen beeinflussen nichts", () => {
    const spam = Array.from({ length: 20 }, (_, i) => R({ userId: "x", paidEur: 1, createdAt: `2026-11-${String(i + 1).padStart(2, "0")}` }));
    const fair = ["a", "b", "c", "d", "e"].map((u, i) => R({ userId: u, paidEur: 1000 + i * 10 }));
    const s = aggregateReports([...spam, ...fair], 5);
    expect(s.sampleSize).toBe(6); // 20 Meldungen von „x“ zählen als eine
    expect(s.paid!.median).toBe(1020); // und der Ausreißer fällt heraus
  });
  it("nur freigegebene, geteilte und vertrauenswürdige Berichte", () => {
    const rs = ["a", "b", "c", "d", "e"].map((u) => R({ userId: u, paidEur: 500 }));
    rs.push(R({ userId: "f", status: "pending", paidEur: 1 }), R({ userId: "g", shareCommunity: false, paidEur: 1 }), R({ userId: "h", trust: "low", paidEur: 1 }));
    expect(aggregateReports(rs, 5)).toMatchObject({ sampleSize: 5, paid: { median: 500 } });
  });
  it("Ausreißer werden entfernt, häufige Mängel mit Anteil", () => {
    expect(withoutOutliers([10, 11, 12, 13, 1000])).toEqual([10, 11, 12, 13]);
    const rs = ["a", "b", "c", "d", "e", "f"].map((u, i) => R({ userId: u, defects: i < 4 ? ["Akku"] : ["Display"] }));
    expect(aggregateReports(rs, 5).commonDefects[0]).toMatchObject({ defect: "Akku", n: 4, share: 67 });
  });
});

describe("Plausibilität & Spam", () => {
  it("markiert Auffälligkeiten", () => {
    expect(plausibilityFlags({ bought: true, paidEur: 100, askingEur: 1000 }, 0)).toContain("price_far_below_asking");
    expect(plausibilityFlags({ bought: true, paidEur: 100, repairCostEur: 5000 }, 0)).toContain("repair_cost_implausible");
    expect(plausibilityFlags({ bought: false, defectsNote: "kauft bei www.billig.example" }, 0)).toContain("contains_link");
    expect(plausibilityFlags({ bought: false }, 7)).toContain("high_velocity");
  });
  it("ohne Zustimmung kein Bericht", () => {
    expect(CommunityReportInputSchema.safeParse({ consent: false, bought: true }).success).toBe(false);
    expect(CommunityReportInputSchema.safeParse({ bought: true }).success).toBe(false);
  });
});

describe("Kaufbericht speichern (Feature-Flag, Datenschutz)", () => {
  let store: LocalStore;
  const report = () => structuredClone(getDemoReport("iphone-15-pro")!) as AnalysisReport;
  beforeEach(async () => {
    store = new LocalStore(path.join(mkdtempSync(path.join(tmpdir(), "cm-")), "db.json"));
    (globalThis as unknown as { __kkStore: LocalStore }).__kkStore = store;
    const r = report();
    await store.createAnalysis({ id: "an_c1", userId: "u1", status: "completed", tier: "full", category: r.listing.category, platform: r.listing.platform, title: "t", createdAt: new Date().toISOString(), report: { ...r, isDemo: false }, aiCostUsd: 0, aiInputTokens: 0, aiOutputTokens: 0, mode: "rules_only" } as AnalysisRecord);
  });
  const input = { consent: true as const, shareCommunity: true, bought: true, paidEur: 700, defects: ["Akku", "Erfunden"], defectsNote: "Verkäufer Max, Tel. 0171 1234567, Akku nur 80 %", satisfaction: 4 };

  it("standardmäßig deaktiviert", async () => {
    await expect(submitReport("u1", "an_c1", input)).rejects.toThrow(/nicht aktiv/);
  });
  it("speichert geschwärzt, nur erlaubte Mängel, Status ausstehend; Widerruf löscht", async () => {
    await store.setConfig({ features: { community: true } });
    const r = await submitReport("u1", "an_c1", input);
    expect(r).toMatchObject({ status: "pending", defects: ["Akku"], consentVersion: expect.any(String) });
    expect(r!.defectsNote).not.toMatch(/0171/);
    await expect(submitReport("u2", "an_c1", input)).rejects.toThrow(/nicht gefunden/); // fremde Analyse
    expect((await getMyReport("u2", "an_c1")).report).toBeNull();
    await moderateReport(r!.id, "approved", "admin@test");
    expect(await deleteMyCommunityData("u1")).toBe(1);
    expect((await getMyReport("u1", "an_c1")).report).toBeNull();
  });
});
