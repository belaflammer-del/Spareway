import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getDemoReport } from "@/lib/demo";
import type { AnalysisReport } from "@/lib/domain/schemas";
import { amountsIn, analyzeReplyRules, openingTemplate, scenarioReply, validateDraft } from "@/lib/negotiation/messages";
import { addSellerReply, createDraft, getNegotiation, recordMyMessage, startOrUpdate } from "@/lib/negotiation/service";
import { buildStrategy } from "@/lib/negotiation/strategy";
import { LocalStore } from "@/lib/store/local";
import type { AnalysisRecord } from "@/lib/store/types";

const audi = () => structuredClone(getDemoReport("audi-a4")!) as AnalysisReport;

describe("Strategie aus Berichtsdaten", () => {
  it("mit Marktdaten: Zielspanne um den Median, Erstangebot darunter, nie über dem Angebotspreis", () => {
    const r = audi();
    const s = buildStrategy({ report: r });
    expect(s.basis).toBe("data");
    expect(s.askingEur).toBe(r.listing.priceEur);
    expect(s.target!.high).toBeLessThanOrEqual(s.askingEur!);
    expect(s.openingEur!).toBeLessThan(s.askingEur!);
    expect(s.explanation).toMatch(/Median/);
    expect(s.args.find((a) => a.basis === "market")?.source).toMatch(/Marktvergleich/);
  });
  it("ohne Marktdaten: nur gekennzeichnete Annahme", () => {
    const r = audi();
    r.market = { ...r.market, status: "insufficient_data", range: undefined };
    const s = buildStrategy({ report: r });
    expect(s.basis).toBe("assumption");
    expect(s.assumptions.join(" ")).toMatch(/Annahme/);
  });
  it("ohne Preis: keine Zahlen", () => {
    const r = audi();
    r.listing.priceEur = undefined;
    r.market = { ...r.market, status: "insufficient_data", range: undefined };
    const s = buildStrategy({ report: r });
    expect(s).toMatchObject({ basis: "none", target: undefined, openingEur: undefined });
  });
  it("nutzt Besichtigungsbefunde als belegte Argumente, erfindet keine", () => {
    const r = audi();
    const s0 = buildStrategy({ report: r });
    const s1 = buildStrategy({
      report: r,
      inspection: { state: "finished", category: "vehicle", startedAt: "x", items: [{ id: "i", group: "g", title: "Bremsscheiben stark eingelaufen", origin: "template", priority: "high", photoSuggested: false, status: "conspicuous", photos: [] }], openQuestions: [], safetyNote: "" },
    });
    expect(s1.args.length).toBe(s0.args.length + 1);
    expect(s1.args.some((a) => a.basis === "inspection" && /Bremsscheiben/.test(a.text))).toBe(true);
  });
  it("Sicherheit vor Preis bei erhöhtem Risiko", () => {
    expect(buildStrategy({ report: audi(), recommendation: "elevated_risk" }).safety.join(" ")).toMatch(/Risiko/);
  });
});

describe("Nachrichten", () => {
  const s = buildStrategy({ report: audi(), ceilingEur: 17_900 });
  it("Vorlage nennt nur das Erstangebot, nie die Obergrenze", () => {
    for (const st of ["friendly", "casual", "factual", "direct", "confident", "short"] as const) {
      const m = openingTemplate(s, st);
      expect(validateDraft(m.text, s, m.usedArgIds).ok).toBe(true);
      expect(m.text).not.toMatch(/17\.900/);
      expect(m.text.length).toBeLessThan(700);
    }
  });
  it("KI-Entwürfe mit erfundenen Beträgen oder Obergrenze werden verworfen", () => {
    expect(validateDraft("Hallo, ich biete 12.345 € – passt das? Grüße", s, []).ok).toBe(false);
    expect(validateDraft("Hallo, mehr als 17.900 € zahle ich nicht. Grüße", s, []).ok).toBe(false);
    expect(validateDraft("Hallo, schau mal hier: https://example.org Grüße", s, []).ok).toBe(false);
    expect(validateDraft("Hallo, Argument a99 ist wichtig. Viele Grüße", s, ["a99"]).ok).toBe(false);
  });
  it("Beträge erkennen", () => {
    expect(amountsIn("Unter 18.000 € gehe ich nicht")).toEqual([18000]);
    expect(amountsIn("17,5k wäre ok")).toEqual([17000]);
  });
});

describe("Verkäuferantworten verstehen", () => {
  const s = buildStrategy({ report: audi() });
  it("„Unter 18.000 € gehe ich nicht.“ → Untergrenze als Gegenangebot", () => {
    const a = analyzeReplyRules("Unter 18.000 € gehe ich nicht.", s);
    expect(a).toMatchObject({ position: "counter", counterOfferEur: 18000 });
    expect(a.reasoning.length).toBeGreaterThan(10);
  });
  it("Anzahlung → Sicherheitswarnung, Abbruch-Empfehlung", () => {
    const a = analyzeReplyRules("Kannst du 200 € anzahlung per PayPal Freunde schicken? Dann reserviere ich.", s);
    expect(a.position).toBe("deposit");
    expect(a.advice).toBe("walk_away");
    expect(a.safetyFlags.length).toBeGreaterThan(0);
  });
  it("Andere Interessenten, Zustimmung, neue Mängel", () => {
    expect(analyzeReplyRules("Es gibt noch andere Interessenten.", s).position).toBe("other_buyers");
    expect(analyzeReplyRules("Okay, machen wir so.", s).advice).toBe("accept");
    expect(analyzeReplyRules("Die Kupplung muss gemacht werden, hat leichtes Geräusch.", s).position).toBe("new_defects");
  });
  it("Szenarien liefern sichere Antworten", () => {
    expect(scenarioReply(s, "deposit", "friendly").text).toMatch(/Anzahlung oder Vorkasse mache ich grundsätzlich nicht/);
  });
});

describe("Verhandlung im Verlauf (ohne KI)", () => {
  let store: LocalStore;
  const rec = (r: AnalysisReport): AnalysisRecord => ({
    id: "an_neg1", userId: "u1", status: "completed", tier: "full", category: r.listing.category, platform: r.listing.platform, title: r.listing.title ?? "Test",
    createdAt: new Date().toISOString(), completedAt: new Date().toISOString(), report: { ...r, isDemo: false }, aiCostUsd: 0, aiInputTokens: 0, aiOutputTokens: 0, mode: "rules_only",
  }) as AnalysisRecord;
  beforeEach(async () => {
    store = new LocalStore(path.join(mkdtempSync(path.join(tmpdir(), "ng-")), "db.json"));
    (globalThis as unknown as { __kkStore: LocalStore }).__kkStore = store;
    await store.createAnalysis(rec(audi()));
  });

  it("Start, Antwort im Kontext, kein doppeltes Argument, Limits", async () => {
    await startOrUpdate("u1", "an_neg1", { style: "friendly", ceilingEur: 18_200 });
    let n = await getNegotiation("u1", "an_neg1");
    expect(n.data!.drafts).toHaveLength(1);
    expect(n.strategy.ceilingSource).toBe("user");
    const first = n.data!.drafts[0];
    await recordMyMessage("u1", "an_neg1", { text: first.text, draftId: first.id });
    await addSellerReply("u1", "an_neg1", { text: "Unter 18.000 € gehe ich nicht." });
    n = await getNegotiation("u1", "an_neg1");
    const seller = n.data!.messages.at(-1)!;
    expect(seller.analysis).toMatchObject({ position: "counter", counterOfferEur: 18000 });
    const draft = n.data!.drafts.at(-1)!;
    expect(draft.forMessageId).toBe(seller.id);
    // Gegenangebot liegt unter der Obergrenze, aber über der Zielspanne → Mitte vorschlagen, nicht die Obergrenze
    expect(draft.text).not.toMatch(/18\.200/);
    for (const id of draft.usedArgIds) expect(first.usedArgIds).not.toContain(id);
    // fremde Kaufakte ist nicht zugänglich
    await expect(getNegotiation("u2", "an_neg1")).rejects.toThrow(/nicht gefunden/);
  });

  it("Entwurfs-Limit greift", async () => {
    await store.setConfig({ v5: { negotiationDrafts: 2 } });
    await startOrUpdate("u1", "an_neg1", {});
    await createDraft("u1", "an_neg1", {});
    await createDraft("u1", "an_neg1", {});
    await expect(createDraft("u1", "an_neg1", {})).rejects.toThrow(/Maximal 2/);
  });
});
