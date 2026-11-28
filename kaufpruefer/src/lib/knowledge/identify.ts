/**
 * Produktidentifikation – deterministisch, ohne KI.
 *
 * Liest aus Inseratsdaten eine strukturierte Produktidentität (Marke, Baureihe/
 * Generation, Modellbezeichnung, Variante, Motorcode, Referenznummer, Speicher …).
 * Unterschiedliche Schreibweisen werden vereinheitlicht („320 d“ → „320d“,
 * „PS5“ → „PlayStation 5“). Was nicht sicher erkennbar ist, wird NICHT geraten,
 * sondern als Unsicherheit bzw. gezielte Rückfrage dokumentiert.
 */
import type { Category } from "../domain/schemas";

export interface ProductIdentity {
  category: Category;
  /** Kanonische Marke, z. B. „BMW“, „Apple“, „Sony“ */
  brand?: string;
  /** Muttermarke/Hersteller, falls abweichend (z. B. Gilera → Piaggio) */
  manufacturer?: string;
  /** Modellfamilie, z. B. „3er“, „iPhone 15 Pro“, „PlayStation 5“, „Submariner“ */
  family?: string;
  /** Baureihe/Generation, z. B. „F31“, „G21“ */
  generation?: string;
  /** Karosserie/Bauform, z. B. „Touring“, „Limousine“ */
  bodyStyle?: string;
  /** Modellbezeichnung/Motorisierung, z. B. „320d“ */
  modelCode?: string;
  /** Ausführung, z. B. „Slim Disc“, „OLED“ */
  edition?: string;
  engineCode?: string;
  /** Referenznummer (Uhren) bzw. Herstellermodellnummer */
  reference?: string;
  storageGb?: number;
  year?: number;
  powerKw?: number;
  /** Normalisierter Schlüssel ohne Jahr – Basis für Duplikaterkennung */
  key: string;
  confidence: "exact" | "probable" | "partial" | "unknown";
  notes: string[];
  questions: string[];
}

/** Text vereinheitlichen: Kleinschreibung, Umlaute, Bindestriche, Leerzeichen. */
export function normalizeText(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[_/|,;:()[\]{}"'+]/g, " ")
    .replace(/(\d)\s+(d|i|e|xd|xi)\b/g, "$1$2") // „320 d“ → „320d“
    .replace(/(\d)\s*(gb|tb)\b/g, "$1$2")
    .replace(/\s*-\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Bekannte Schreibweisen → kanonische Marke (+ Muttermarke). */
const BRANDS: { canonical: string; aliases: string[]; manufacturer?: string }[] = [
  { canonical: "BMW", aliases: ["bmw", "bayerische motoren werke"] },
  { canonical: "Mercedes-Benz", aliases: ["mercedes", "mercedes benz", "mb", "daimler"] },
  { canonical: "Volkswagen", aliases: ["vw", "volkswagen"] },
  { canonical: "Audi", aliases: ["audi"] },
  { canonical: "Porsche", aliases: ["porsche"] },
  { canonical: "Opel", aliases: ["opel"] },
  { canonical: "Ford", aliases: ["ford"] },
  { canonical: "Skoda", aliases: ["skoda", "škoda"] },
  { canonical: "Seat", aliases: ["seat"] },
  { canonical: "Cupra", aliases: ["cupra"], manufacturer: "Seat" },
  { canonical: "Toyota", aliases: ["toyota"] },
  { canonical: "Gilera", aliases: ["gilera"], manufacturer: "Piaggio" },
  { canonical: "Vespa", aliases: ["vespa"], manufacturer: "Piaggio" },
  { canonical: "Piaggio", aliases: ["piaggio"] },
  { canonical: "Apple", aliases: ["apple", "iphone", "ipad", "macbook"] },
  { canonical: "Samsung", aliases: ["samsung", "galaxy"] },
  { canonical: "Google", aliases: ["google", "pixel"] },
  { canonical: "Sony", aliases: ["sony", "playstation", "ps5", "ps4"] },
  { canonical: "Microsoft", aliases: ["microsoft", "xbox"] },
  { canonical: "Nintendo", aliases: ["nintendo"] },
  { canonical: "Rolex", aliases: ["rolex"] },
  { canonical: "Omega", aliases: ["omega"] },
  { canonical: "Tudor", aliases: ["tudor"], manufacturer: "Rolex" },
  { canonical: "Moncler", aliases: ["moncler"] },
  { canonical: "Louis Vuitton", aliases: ["louis vuitton", "lv"] },
];

export function canonicalBrand(raw?: string, text = ""): { brand?: string; manufacturer?: string } {
  const hay = ` ${normalizeText(`${raw ?? ""} ${text}`)} `;
  const own = raw ? normalizeText(raw) : "";
  // Eigene Markenangabe hat Vorrang vor Treffern im Fließtext
  const pick = BRANDS.find((b) => own && b.aliases.includes(own)) ?? BRANDS.find((b) => b.aliases.some((a) => hay.includes(` ${a} `)));
  if (pick) return { brand: pick.canonical, manufacturer: pick.manufacturer };
  return { brand: raw?.trim() || undefined };
}

function yearIn(text: string): number | undefined {
  const m = text.match(/\b(19[89]\d|20[0-4]\d)\b/);
  return m ? Number(m[1]) : undefined;
}

function storageIn(text: string): number | undefined {
  const m = text.match(/\b(\d{2,4})(gb|tb)\b/);
  if (!m) return undefined;
  return m[2] === "tb" ? Number(m[1]) * 1024 : Number(m[1]);
}

/* ── Kategorie-spezifische Erkennung ─────────────────────────── */

function vehicle(id: ProductIdentity, t: string) {
  if (id.brand === "BMW") {
    const code = t.match(/\b([1-8])(\d{2})(d|i|e|xd|xi)\b/);
    if (code) {
      id.modelCode = `${code[1]}${code[2]}${code[3]}`;
      id.family = `${code[1]}er`;
    }
    const series = t.match(/\b([1-8])\s?er\b|\b([1-8]) series\b/);
    if (!id.family && series) id.family = `${series[1] ?? series[2]}er`;
    const gen = t.match(/\b([efgu]\d{2})\b/);
    // „E10“/„E85“ sind Kraftstoffsorten, keine Baureihe
    if (gen && !/^e(10|85)$/.test(gen[1])) id.generation = gen[1].toUpperCase();
    // Bekannte Motorbaureihen, optional mit Hubraum-/Leistungszusatz (z. B. B47D20, N47D20)
    const eng = t.match(/\b(m57|n47|n57|b37|b38|b47|b48|b57|b58|n20|n26|n52|n53|n54|n55|s55|s58)(d\d{2}|b\d{2})?[a-z]?\b/);
    if (eng) id.engineCode = eng[0].toUpperCase();
  } else if (id.brand === "Mercedes-Benz") {
    const cls = t.match(/\b([abcegs])\s?(\d{3})\s?(d|cdi)?\b/);
    if (cls) {
      id.family = `${cls[1].toUpperCase()}-Klasse`;
      id.modelCode = `${cls[1].toUpperCase()} ${cls[2]}${cls[3] ? ` ${cls[3]}` : ""}`.trim();
    }
    const gen = t.match(/\b([wsvca]\d{3})\b/);
    if (gen) id.generation = gen[1].toUpperCase();
  } else if (id.brand === "Volkswagen") {
    const golf = t.match(/\bgolf\s?(\d|vii|viii|vi)\b/);
    if (golf) {
      const roman: Record<string, string> = { vi: "6", vii: "7", viii: "8" };
      id.family = "Golf";
      id.generation = `Golf ${roman[golf[1]] ?? golf[1]}`;
    }
    const ea = t.match(/\b(ea\s?\d{3})\b/);
    if (ea) id.engineCode = ea[1].replace(/\s/, "").toUpperCase();
  }
  if (/\b(touring|kombi|avant|variant|estate|sports tourer|t modell)\b/.test(t)) id.bodyStyle = "Touring";
  else if (/\b(limousine|sedan)\b/.test(t)) id.bodyStyle = "Limousine";
  else if (/\b(cabrio|cabriolet)\b/.test(t)) id.bodyStyle = "Cabrio";
  else if (/\b(coupe)\b/.test(t)) id.bodyStyle = "Coupé";
  else if (/\bgran turismo\b|\bgt\b/.test(t)) id.bodyStyle = "Gran Turismo";
}

function electronics(id: ProductIdentity, t: string) {
  const ip = t.match(/\biphone (\d{1,2})( pro max| pro| plus| mini)?\b/);
  if (ip) {
    id.brand = "Apple";
    id.family = `iPhone ${ip[1]}${ip[2] ? ip[2].replace(/\b\w/g, (c) => c.toUpperCase()) : ""}`;
  }
  const gs = t.match(/\bgalaxy (s|a|z fold|z flip)\s?(\d{1,2})( ultra| plus| fe|\+)?\b/);
  if (gs) {
    id.brand = "Samsung";
    id.family = `Galaxy ${gs[1].toUpperCase()}${gs[2]}${gs[3] ? ` ${gs[3].trim().replace("+", "Plus").replace(/\b\w/g, (c) => c.toUpperCase())}` : ""}`;
  }
  const px = t.match(/\bpixel (\d{1,2})( pro| a)?\b/);
  if (px) {
    id.brand = "Google";
    id.family = `Pixel ${px[1]}${px[2] ? px[2].toUpperCase().replace(" PRO", " Pro").replace(" A", "a") : ""}`;
  }
  const model = t.match(/\b(a\d{4})\b/); // Apple-Modellnummer, z. B. A2848
  if (model) id.reference = model[1].toUpperCase();
}

function gaming(id: ProductIdentity, t: string) {
  if (/\b(playstation 5|ps5)\b/.test(t)) {
    id.brand = "Sony";
    id.family = "PlayStation 5";
    const ed: string[] = [];
    if (/\bslim\b/.test(t)) ed.push("Slim");
    if (/\bpro\b/.test(t)) ed.push("Pro");
    if (/\b(digital|digital edition)\b/.test(t)) ed.push("Digital");
    else if (/\b(disc|disk|laufwerk|blu ray)\b/.test(t)) ed.push("Disc");
    if (ed.length) id.edition = ed.join(" ");
  } else if (/\bxbox series (x|s)\b/.test(t)) {
    id.brand = "Microsoft";
    id.family = `Xbox Series ${t.match(/\bxbox series (x|s)\b/)![1].toUpperCase()}`;
  } else if (/\b(nintendo )?switch\b/.test(t)) {
    id.brand = "Nintendo";
    id.family = /\bswitch 2\b/.test(t) ? "Switch 2" : "Switch";
    if (/\boled\b/.test(t)) id.edition = "OLED";
    else if (/\blite\b/.test(t)) id.edition = "Lite";
  }
}

const WATCH_FAMILIES = ["submariner", "datejust", "gmt master ii", "daytona", "explorer", "sea dweller", "yacht master", "day date", "speedmaster", "seamaster", "black bay"];

function watches(id: ProductIdentity, t: string, raw: string) {
  const fam = WATCH_FAMILIES.find((f) => t.includes(f));
  if (fam) id.family = fam.replace(/\b\w/g, (c) => c.toUpperCase()).replace("Gmt Master Ii", "GMT-Master II").replace("Sea Dweller", "Sea-Dweller").replace("Yacht Master", "Yacht-Master").replace("Day Date", "Day-Date");
  // Referenznummern: 5–6 Ziffern + optionale Buchstaben (z. B. 126610LN, 16610)
  const ref = raw.match(/\b(\d{5,6}[A-Z]{0,4})\b/);
  if (ref) id.reference = ref[1].toUpperCase();
}

/** Liest die Produktidentität aus den Inseratsfeldern. */
export function identifyProduct(l: {
  category: Category;
  brand?: string;
  model?: string;
  variant?: string;
  title?: string;
  engine?: string;
  year?: number;
  storageGb?: number;
  powerKw?: number;
  firstRegistration?: string;
}): ProductIdentity {
  const raw = [l.brand, l.model, l.variant, l.engine, l.title].filter(Boolean).join(" ");
  const t = normalizeText(raw);
  const { brand, manufacturer } = canonicalBrand(l.brand, raw);
  const id: ProductIdentity = { category: l.category, brand, manufacturer, key: "", confidence: "unknown", notes: [], questions: [] };
  id.year = l.year ?? (l.firstRegistration ? yearIn(l.firstRegistration) : undefined);
  id.storageGb = l.storageGb ?? storageIn(t);
  id.powerKw = l.powerKw;

  if (l.category === "vehicle") vehicle(id, t);
  else if (l.category === "electronics") electronics(id, t);
  else if (l.category === "gaming_collectibles") gaming(id, t);
  else if (l.category === "watches_jewelry") watches(id, t, raw.toUpperCase());
  // Allgemeiner Rückfall: Modellangabe des Inserats als Familie
  if (!id.family && l.model) id.family = l.model.trim().slice(0, 80);

  // Vollständigkeit & gezielte Rückfragen
  if (!id.brand) id.questions.push("Von welchem Hersteller bzw. welcher Marke ist der Artikel?");
  if (!id.family) id.questions.push("Wie lautet die genaue Modellbezeichnung?");
  if (l.category === "vehicle") {
    if (!id.year) id.questions.push("Welches Baujahr bzw. welche Erstzulassung hat das Fahrzeug?");
    if (!id.engineCode) id.notes.push("Motorcode nicht angegeben – motorspezifische Hinweise nur bei eindeutiger Zuordnung.");
  }
  if (l.category === "electronics" && /iphone|galaxy|pixel/i.test(id.family ?? "") && !id.storageGb) id.questions.push("Welche Speichergröße hat das Gerät?");
  if (l.category === "watches_jewelry" && !id.reference) id.questions.push("Wie lautet die Referenznummer der Uhr (steht auf den Papieren bzw. zwischen den Bandanstößen)?");

  const precise = !!(id.generation || id.reference || id.engineCode || (l.category === "electronics" && id.family && id.storageGb) || (l.category === "gaming_collectibles" && id.edition));
  id.confidence = id.brand && id.family ? (precise ? "exact" : "partial") : id.brand || id.family ? "partial" : "unknown";
  id.key = identityKey(id);
  return id;
}

/** Normalisierter Schlüssel (ohne Jahr), z. B. „vehicle|bmw|3er|f31“. */
export function identityKey(id: Pick<ProductIdentity, "category" | "brand" | "family" | "generation">): string {
  return [id.category, id.brand, id.family, id.generation].map((x) => normalizeText(String(x ?? "")).replace(/\s/g, "-")).join("|");
}
