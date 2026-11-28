/**
 * Echter Analysefortschritt – gespeist aus dem Protokoll der Pipeline.
 * Keine Zeitsimulation: Eine Phase gilt erst als erledigt, wenn ihre Schritte
 * tatsächlich gelaufen sind. Übersprungene/eingeschränkte Schritte werden so
 * angezeigt (z. B. „keine Vergleichsdaten“).
 *
 * Hinweis: Speicher im Prozess (eine Server-Instanz). Bei mehreren Instanzen
 * zeigt die Oberfläche bis zum Abschluss nur „läuft“ an – der Bericht selbst
 * ist davon unabhängig.
 */
export type StepStatus = "running" | "ok" | "skipped" | "failed" | "partial";
export type PhaseStatus = "pending" | "running" | "done" | "limited";

export interface ProgressPhase {
  id: string;
  label: string;
  status: PhaseStatus;
  note?: string;
}

const PHASES: { id: string; label: string; match: (step: string) => boolean }[] = [
  { id: "capture", label: "Angebot wird erfasst", match: (s) => s === "validate" || s.startsWith("import") || s === "extract" },
  { id: "identify", label: "Produkt wird identifiziert", match: (s) => s === "identify" || s === "knowledge" },
  { id: "market", label: "Marktdaten werden ausgewertet", match: (s) => s.startsWith("market") },
  { id: "product", label: "Produktschwachstellen werden geprüft", match: (s) => s === "weaknesses" || s === "images" },
  { id: "risk", label: "Risikofaktoren werden untersucht", match: (s) => s.startsWith("seller") || s === "risk" || s === "risks" || s === "reviews" },
  { id: "result", label: "Kaufempfehlung wird erstellt", match: (s) => s === "compose" || s === "score" || s === "report" },
];

interface Entry {
  steps: { step: string; status: StepStatus; note?: string }[];
  state: "running" | "done" | "failed";
  at: number;
}
const g = globalThis as unknown as { __dnProgress?: Map<string, Entry> };
const map: Map<string, Entry> = (g.__dnProgress ??= new Map<string, Entry>());
const TTL = 15 * 60_000;

function gc() {
  const now = Date.now();
  for (const [k, v] of map) if (now - v.at > TTL) map.delete(k);
}

export function progressStart(id: string) {
  gc();
  map.set(id, { steps: [{ step: "validate", status: "running" }], state: "running", at: Date.now() });
}

export function progressStep(id: string, s: { step: string; status: StepStatus; note?: string }) {
  const e = map.get(id);
  if (!e) return;
  const i = e.steps.findIndex((x) => x.step === s.step);
  if (i >= 0) e.steps[i] = s;
  else e.steps.push(s);
  e.at = Date.now();
}

export function progressEnd(id: string, ok: boolean) {
  const e = map.get(id);
  if (!e) return;
  e.state = ok ? "done" : "failed";
  e.at = Date.now();
}

const MARKET_NOTE = (note?: string) => (note && /unzureichend|insufficient|keine|zu wenige/i.test(note) ? "zu wenige Vergleichsdaten" : note);

const NOTE: Record<string, (s: { status: StepStatus; note?: string }) => string> = {
  identify: () => "Modell nicht eindeutig",
  images: (s) => (s.status === "skipped" ? "ohne KI-Bildanalyse" : "Bildanalyse eingeschränkt"),
  seller: () => "Verkäuferprüfung eingeschränkt",
};

/** Phasen aus den tatsächlich gemeldeten Schritten ableiten. */
export function phasesFrom(steps: Entry["steps"], state: Entry["state"]): ProgressPhase[] {
  const out: ProgressPhase[] = PHASES.map((p) => ({ id: p.id, label: p.label, status: "pending" as PhaseStatus }));
  let lastStarted = -1;
  PHASES.forEach((p, k) => {
    const mine = steps.filter((s) => p.match(s.step));
    if (!mine.length) return;
    lastStarted = Math.max(lastStarted, k);
    const running = mine.some((s) => s.status === "running");
    // Nicht angeforderte Zusatzprüfungen (z. B. Verkäufer) schränken die Phase nicht ein
    const limited = mine.find((s) => (s.status === "skipped" || s.status === "failed" || s.status === "partial") && !/nicht angefordert/i.test(s.note ?? ""));
    out[k].status = running ? "running" : limited ? "limited" : "done";
    if (limited && !running) out[k].note = NOTE[limited.step]?.(limited) ?? (p.id === "market" ? MARKET_NOTE(limited.note) ?? "eingeschränkt" : limited.status === "skipped" ? "nicht verfügbar" : "eingeschränkt");
  });
  // Phasen ohne eigene Meldung, die vor einer gestarteten Phase liegen, wurden übersprungen/ohne Daten erledigt
  for (let k = 0; k < lastStarted; k++) if (out[k].status === "pending") out[k].status = "done";
  if (state === "done") {
    for (const p of out) if (p.status === "pending" || p.status === "running") p.status = "done";
  } else if (state === "running" && lastStarted >= 0 && out[lastStarted].status !== "running" && lastStarted + 1 < out.length) {
    // Nächste Phase hat begonnen, sobald die vorige abgeschlossen ist
    out[lastStarted + 1].status = "running";
  }
  return out;
}

export function progressGet(id: string): { state: Entry["state"] | "unknown"; phases: ProgressPhase[] } {
  const e = map.get(id);
  if (!e) return { state: "unknown", phases: PHASES.map((p) => ({ id: p.id, label: p.label, status: "pending" })) };
  return { state: e.state, phases: phasesFrom(e.steps, e.state) };
}
