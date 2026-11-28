/** Eigenschaften aus Angebotstiteln lesen (nur eindeutige Muster, sonst „unbekannt“). */
import { normalizeText } from "../knowledge/identify";

export function extractFromTitle(title: string) {
  const t = normalizeText(title);
  const out: { year?: number; mileageKm?: number; storageGb?: number; powerKw?: number; batteryPct?: number } = {};
  const y = title.match(/\b(?:bj\.?|baujahr|ez)?\s*((?:19[89]|20[0-4])\d)\b/i);
  if (y) out.year = Number(y[1]);
  const km = title.match(/\b(\d{1,3}(?:[.\s]\d{3})+|\d{4,6}|\d{1,3}\s?(?:tkm|tsd\.?\s?km))\s*(?:km)?\b(?=[^\d]*(?:km|tkm))/i);
  if (km) {
    const raw = km[1];
    const v = /tkm|tsd/i.test(raw) ? Number(raw.replace(/\D/g, "")) * 1000 : Number(raw.replace(/\D/g, ""));
    if (v > 0 && v < 2_000_000) out.mileageKm = v;
  }
  const st = t.match(/\b(\d{2,4})(gb|tb)\b/);
  if (st) out.storageGb = st[2] === "tb" ? Number(st[1]) * 1024 : Number(st[1]);
  const ps = t.match(/\b(\d{2,4})\s?(ps|kw)\b/);
  if (ps) out.powerKw = ps[2] === "ps" ? Math.round(Number(ps[1]) * 0.7355) : Number(ps[1]);
  const bat = t.match(/\b(?:akku|batterie|battery)\w*\s*(\d{2,3})\s*%|\b(\d{2,3})\s*%\s*(?:akku|batterie|battery)/);
  if (bat) out.batteryPct = Number(bat[1] ?? bat[2]);
  return out;
}
