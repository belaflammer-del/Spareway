import { describe, expect, it } from "vitest";
import { phasesFrom, progressEnd, progressGet, progressStart, progressStep } from "@/lib/pipeline/progress";

describe("Echter Analysefortschritt", () => {
  it("zeigt nur gemeldete Schritte als erledigt", () => {
    progressStart("an_t1");
    progressStep("an_t1", { step: "validate", status: "ok" });
    progressStep("an_t1", { step: "identify", status: "ok" });
    progressStep("an_t1", { step: "market", status: "running" });
    const p = progressGet("an_t1").phases;
    expect(p.map((x) => x.status)).toEqual(["done", "done", "running", "pending", "pending", "pending"]);
  });
  it("kennzeichnet fehlende Daten statt sie als geprüft auszugeben", () => {
    const p = phasesFrom(
      [
        { step: "validate", status: "ok" },
        { step: "identify", status: "partial" },
        { step: "market", status: "ok" },
        { step: "images", status: "skipped" },
        { step: "seller", status: "skipped", note: "Nicht angefordert" },
        { step: "risk", status: "ok" },
      ],
      "running",
    );
    expect(p[1]).toMatchObject({ status: "limited", note: "Modell nicht eindeutig" });
    expect(p[3]).toMatchObject({ status: "limited", note: "ohne KI-Bildanalyse" });
    expect(p[4].status).toBe("done"); // nicht angeforderte Verkäuferprüfung schränkt nicht ein
    expect(p[5].status).toBe("running");
  });
  it("Abschluss markiert die letzte Phase", () => {
    progressStart("an_t2");
    progressStep("an_t2", { step: "validate", status: "ok" });
    progressEnd("an_t2", true);
    expect(progressGet("an_t2").phases.every((x) => x.status === "done")).toBe(true);
    expect(progressGet("an_unbekannt").state).toBe("unknown");
  });
});
