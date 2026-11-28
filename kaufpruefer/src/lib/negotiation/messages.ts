/**
 * Nachrichten an Verkäufer – Vorlagen (ohne KI) und Prüfungen für KI-Entwürfe.
 * Grundsätze: kurz, natürlich, nur belegte Argumente, keine erfundenen Mängel,
 * die persönliche Obergrenze wird nie verraten. Nichts wird automatisch versendet.
 */
import { formatEur } from "../domain/labels";
import type { Arg, ReplyAnalysis, Scenario, Strategy, Style } from "./schemas";

const GREET: Record<Style, string> = { friendly: "Hallo,", casual: "Hi,", factual: "Guten Tag,", direct: "Hallo,", confident: "Hallo,", short: "Hallo," };
const BYE: Record<Style, string> = { friendly: "Viele Grüße", casual: "Grüße", factual: "Mit freundlichen Grüßen", direct: "Grüße", confident: "Beste Grüße", short: "VG" };

function argLine(a: Arg, style: Style): string {
  const t = a.text.replace(/\.$/, "");
  return style === "short" ? t : `${t}.`;
}

/** Wählt bis zu n Argumente, bevorzugt noch nicht verwendete. */
export function pickArgs(s: Strategy, used: Set<string>, n: number): Arg[] {
  const order: Arg["basis"][] = ["inspection", "costs", "market", "image", "knowledge", "listing_gap", "price_history", "chat"];
  const sorted = [...s.args].sort((a, b) => order.indexOf(a.basis) - order.indexOf(b.basis));
  const fresh = sorted.filter((a) => !used.has(a.id));
  return (fresh.length ? fresh : sorted).slice(0, n);
}

export function openingTemplate(s: Strategy, style: Style, used: Set<string> = new Set()): { text: string; usedArgIds: string[] } {
  const args = pickArgs(s, used, style === "short" ? 1 : 2);
  const price = s.openingEur != null ? formatEur(s.openingEur) : null;
  const lines: string[] = [GREET[style], ""];
  if (style === "short") {
    lines.push(`ich hätte Interesse.${args[0] ? ` ${argLine(args[0], style)}.` : ""}${price ? ` Wären ${price} ok?` : " Ist beim Preis etwas möglich?"}`);
  } else {
    const intro = {
      friendly: "danke für dein Angebot, das gefällt mir gut.",
      casual: "dein Angebot gefällt mir.",
      factual: "ich interessiere mich für Ihr Angebot.",
      direct: "ich interessiere mich für das Angebot.",
      confident: "ich habe ernsthaftes Interesse und könnte zeitnah kaufen.",
      short: "",
    }[style];
    lines.push(intro);
    if (args.length) {
      lines.push("", style === "factual" ? "Mir sind beim Vergleich folgende Punkte aufgefallen:" : "Mir ist dabei aufgefallen:");
      for (const a of args) lines.push(`– ${argLine(a, style)}`);
    }
    lines.push("");
    if (price)
      lines.push(
        {
          friendly: `Wären ${price} für dich in Ordnung?`,
          casual: `Würdest du ${price} machen?`,
          factual: `Ich biete Ihnen ${price}.`,
          direct: `Mein Angebot: ${price}.`,
          confident: `Ich kann dir ${price} anbieten und mich schnell um die Abholung kümmern.`,
          short: "",
        }[style],
      );
    else lines.push(style === "casual" ? "Geht beim Preis noch was?" : "Ist beim Preis noch etwas möglich?");
  }
  lines.push("", BYE[style]);
  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n").trim(), usedArgIds: args.map((a) => a.id) };
}

/* ── Verkäuferantwort verstehen (regelbasiert) ───────────────── */

/** Euro-Beträge aus einem Text („17.500 €“, „17500“, „17,5k“). Nur plausible Größenordnungen. */
export function amountsIn(text: string, around?: number): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(\d{1,3}(?:[.\s]\d{3})+|\d{2,7})(?:,(\d{1,2}))?\s*(k|tsd)?\s*(€|eur|euro)?/gi)) {
    let v = Number(m[1].replace(/[.\s]/g, ""));
    if (m[3]) v *= 1000;
    if (!m[4] && !m[3] && around != null && (v < around * 0.3 || v > around * 2)) continue;
    if (v >= 10 && v < 10_000_000) out.push(v);
  }
  return out;
}

export function analyzeReplyRules(text: string, s: Strategy): ReplyAnalysis {
  const t = text.toLowerCase();
  const flags: string[] = [];
  const info: string[] = [];
  let position: ReplyAnalysis["position"] = "unclear";
  const amounts = amountsIn(text, s.askingEur).filter((a) => s.askingEur == null || (a >= s.askingEur * 0.4 && a <= s.askingEur * 1.2));
  const counter = amounts.length ? amounts[amounts.length - 1] : undefined;

  if (/\b(anzahlung|reservier\w* gegen|vorab (überweis|zahl)|vorkasse|western union|paypal freunde|freunde und familie|gutschein|kaution vorab)\b/.test(t)) {
    position = "deposit";
    flags.push("Verkäufer verlangt eine Vorauszahlung bzw. Anzahlung – typisches Betrugsmuster. Nicht zahlen, nur bei Übergabe bzw. mit Käuferschutz.");
  } else if (/\b(nicht verhandelbar|festpreis|kein spielraum|gehe ich nicht|unter \d|letzter preis|vb ist|nein danke|keine chance)\b/.test(t) && !counter) position = "rejects";
  else if (counter != null && (s.askingEur == null || counter < s.askingEur)) position = "counter";
  else if (/\b(andere interessenten|viele anfragen|noch jemand|besichtigung am|weitere anfragen|schon reserviert)\b/.test(t)) position = "other_buyers";
  else if (/\b(sofort|heute noch|schnell abhol|morgen abhol|wenn du schnell|bei sofortiger)\b/.test(t)) position = "quick_deal";
  else if (/\b(einverstanden|passt|deal|okay|ok\b|machen wir|abgemacht)\b/.test(t)) position = "accepts";
  else if (/\?/.test(t)) position = "question";
  if (counter != null && position === "rejects") position = "counter";
  if (/\b(kratzer|delle|defekt|macke|riss|rost|ölverlust|klappert|geräusch|leuchtet|fehler|akku schwach|tausch fällig|muss gemacht werden)\b/.test(t)) {
    if (position === "unclear" || position === "question") position = "new_defects";
    info.push("Verkäufer nennt (neue) Mängel – prüfen, ob das im Inserat stand, und bei der Besichtigung genau ansehen.");
  }
  if (/\b(ausland|spedition|kurier|treuhand|versand nur)\b/.test(t)) flags.push("Hinweis auf Versand/Spedition/Ausland – bei hochpreisigen Artikeln nur persönliche Übergabe.");
  if (counter != null) info.push(`Genannter Betrag: ${formatEur(counter)}.`);

  let advice: ReplyAnalysis["advice"] = "continue";
  let reasoning = "";
  if (flags.length) {
    advice = position === "deposit" ? "walk_away" : "clarify";
    reasoning = "Sicherheit geht vor: erst die Zahlungs-/Übergabebedingungen klären, dann über den Preis reden.";
  } else if (position === "accepts") {
    advice = "accept";
    reasoning = "Der Verkäufer stimmt zu. Halte die Einigung schriftlich fest und bezahle erst bei Übergabe.";
  } else if (position === "counter" && counter != null) {
    if (s.ceilingEur != null && counter <= s.ceilingEur && s.target && counter <= s.target.high) {
      advice = "accept";
      reasoning = `Das Gegenangebot (${formatEur(counter)}) liegt in deiner Zielspanne und unter deiner Obergrenze.`;
    } else if (s.ceilingEur != null && counter > s.ceilingEur) {
      advice = s.target ? "continue" : "pause";
      reasoning = `Das Gegenangebot liegt über deiner persönlichen Obergrenze. Ein weiterer Schritt ist möglich – oder du lässt es.`;
    } else {
      advice = "continue";
      reasoning = "Gegenangebot zwischen deinem Angebot und dem Angebotspreis – ein Treffen in der Mitte ist oft realistisch.";
    }
  } else if (position === "rejects") {
    advice = s.args.length ? "pause" : "walk_away";
    reasoning = s.args.length
      ? "Ein klares Nein. Du kannst einmal sachlich nachfassen – ohne Druck – oder die Suche fortsetzen."
      : "Ohne belegbare Argumente ist weiteres Verhandeln wenig aussichtsreich.";
  } else if (position === "other_buyers") reasoning = "Nicht unter Druck setzen lassen. Bleib bei deinem begründeten Angebot.";
  else if (position === "quick_deal") reasoning = "Schnelle Abholung gegen Preisnachlass kann fair sein – aber nicht auf Besichtigung und sichere Zahlung verzichten.";
  else if (position === "new_defects") reasoning = "Neue Mängel sind ein sachlicher Grund, den Preis anzupassen – oder vom Kauf abzusehen.";
  else reasoning = "Antwort ohne klare Preisaussage. Nachfragen, wie der Verkäufer zum Angebot steht.";

  return { counterOfferEur: counter, position, newInfo: info, contradictions: [], safetyFlags: flags, advice, reasoning, basis: "rule" };
}

/** Antwortvorschlag passend zur Lage (Vorlage, ohne KI). */
export function replyTemplate(s: Strategy, a: ReplyAnalysis, style: Style, used: Set<string>, myLastOfferEur?: number): { text: string; usedArgIds: string[] } {
  const hi = GREET[style];
  const bye = BYE[style];
  const fresh = pickArgs(s, used, 1).filter((x) => !used.has(x.id));
  const mid = a.counterOfferEur != null && myLastOfferEur != null ? Math.round((a.counterOfferEur + myLastOfferEur) / 2 / (a.counterOfferEur >= 2000 ? 50 : 10)) * (a.counterOfferEur >= 2000 ? 50 : 10) : undefined;
  const capped = mid != null && s.ceilingEur != null ? Math.min(mid, s.ceilingEur) : mid;
  let body: string;
  switch (a.position) {
    case "deposit":
      body = "eine Anzahlung oder Vorkasse mache ich grundsätzlich nicht. Gern bezahle ich bei der Übergabe vor Ort – oder über einen Bezahlweg mit Käuferschutz.";
      break;
    case "accepts":
      body = "super, dann machen wir es so. Wann passt dir die Übergabe? Bezahlung dann direkt vor Ort.";
      break;
    case "counter":
      body =
        a.counterOfferEur != null && s.ceilingEur != null && a.counterOfferEur <= s.ceilingEur && s.target && a.counterOfferEur <= s.target.high
          ? `${formatEur(a.counterOfferEur)} passt für mich. Wann können wir die Übergabe machen?`
          : capped != null
            ? `danke für dein Entgegenkommen. Wollen wir uns bei ${formatEur(capped)} treffen?${fresh[0] ? ` ${argLine(fresh[0], style)}` : ""}`
            : `danke. ${fresh[0] ? argLine(fresh[0], style) + " " : ""}Ist da noch ein kleiner Schritt möglich?`;
      break;
    case "rejects":
      body = fresh[0] ? `verstehe ich. ${argLine(fresh[0], style)} Falls sich doch etwas bewegen lässt, melde dich gern.` : "alles klar, danke für die schnelle Antwort. Falls sich doch etwas bewegen lässt, melde dich gern.";
      break;
    case "other_buyers":
      body = `verstehe. Mein Angebot${myLastOfferEur ? ` von ${formatEur(myLastOfferEur)}` : ""} steht – ich wäre ein verbindlicher Käufer und könnte zeitnah vorbeikommen.`;
      break;
    case "quick_deal":
      body = `schnelle Abholung ist für mich möglich. ${capped ? `Bei ${formatEur(capped)} wäre ich dabei.` : "Was wäre dann dein Preis?"} Ich würde mir den Artikel vor Ort kurz ansehen und dann direkt bezahlen.`;
      break;
    case "new_defects":
      body = "danke für den Hinweis. Das würde ich mir bei der Besichtigung genauer ansehen – je nach Befund müssten wir beim Preis noch einmal sprechen.";
      break;
    default:
      body = `danke für die Rückmeldung. Wie stehst du zu meinem Vorschlag${myLastOfferEur ? ` von ${formatEur(myLastOfferEur)}` : ""}?`;
  }
  if (style === "factual") body = body.replace(/\bdu\b/g, "Sie").replace(/\bdir\b/g, "Ihnen").replace(/\bdein(e|em|en)?\b/g, "Ihr$1").replace(/\bmeld dich\b|\bmelde dich\b/g, "melden Sie sich");
  if (style === "short") body = body.split(/(?<=[.?!])\s/)[0];
  return { text: `${hi}\n\n${body}\n\n${bye}`, usedArgIds: fresh.map((x) => x.id) };
}

export function scenarioReply(s: Strategy, sc: Scenario, style: Style): { text: string; note?: string } {
  const fake: ReplyAnalysis = {
    position: sc === "quick_pickup" ? "quick_deal" : sc,
    counterOfferEur: sc === "counter" && s.askingEur && s.openingEur ? Math.round((s.askingEur * 0.6 + s.openingEur * 0.4) / 50) * 50 : undefined,
    newInfo: [],
    contradictions: [],
    safetyFlags: [],
    advice: "continue",
    reasoning: "",
    basis: "rule",
  };
  const r = replyTemplate(s, fake, style, new Set(), s.openingEur);
  const note: Partial<Record<Scenario, string>> = {
    deposit: "Sicherheitsregel: Nie anzahlen. Das ist eines der häufigsten Betrugsmuster.",
    other_buyers: "Oft ein Druckmittel. Bleib ruhig – ohne Zeitdruck entscheidest du besser.",
    new_defects: "Neue Mängel sachlich bewerten; im Zweifel Fachwerkstatt bzw. Fachhändler fragen.",
    quick_pickup: "Nicht auf Besichtigung und Prüfung verzichten, nur weil es schnell gehen soll.",
    counter: "Beispielhaft gerechnet mit einem Gegenangebot zwischen Erstangebot und Angebotspreis.",
  };
  return { text: r.text, note: note[sc] };
}

/**
 * Prüft einen KI-Entwurf: Nur erlaubte Beträge, nie die Obergrenze, keine Links,
 * nur bekannte Argument-IDs, angemessene Länge.
 */
export function validateDraft(text: string, s: Strategy, usedArgIds: string[], extraAllowed: number[] = []): { ok: boolean; reason?: string } {
  if (text.length < 20 || text.length > 900) return { ok: false, reason: "Länge" };
  if (/https?:\/\/|www\./i.test(text)) return { ok: false, reason: "Link" };
  if (usedArgIds.some((id) => !s.args.some((a) => a.id === id))) return { ok: false, reason: "unbekanntes Argument" };
  const allowed = [s.openingEur, s.target?.low, s.target?.high, s.askingEur, s.market?.lowEur, s.market?.highEur, s.market?.medianEur, ...s.args.map((a) => a.amountEur), ...extraAllowed].filter((x): x is number => x != null);
  for (const a of amountsIn(text, s.askingEur)) {
    if (s.ceilingEur != null && a === s.ceilingEur && !allowed.includes(a)) return { ok: false, reason: "Obergrenze verraten" };
    if (!allowed.some((x) => Math.abs(x - a) <= Math.max(1, x * 0.005))) return { ok: false, reason: `nicht belegter Betrag ${a}` };
  }
  return { ok: true };
}
