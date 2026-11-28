/**
 * Asset-Register für Produktvisualisierungen (Startseite, Analyse, leere Zustände).
 *
 * Neues Asset hinzufügen:
 *  1. Rendering mit transparentem Hintergrund erzeugen (z. B. Blender oder
 *     scripts/… Studio-Render) → public/showcase/<key>-720|1280.(avif|webp)
 *     (Anleitung: docs/V6-DESIGN.md, Abschnitt „Assets austauschen“).
 *  2. Eintrag unten ergänzen – inkl. Quelle und Lizenz. Ohne geklärte Lizenz
 *     KEIN Eintrag.
 *  3. Optional: echtes 3D-Modell (GLB) unter public/models/ und `model` setzen.
 */
import type { Category } from "../domain/schemas";

export interface ShowcaseAsset {
  key: string;
  category: Category;
  label: string;
  /** Alternativtext */
  alt: string;
  /** Basis-Pfad ohne Größe/Endung, z. B. /showcase/car */
  src: string;
  /** Seitenverhältnis Breite/Höhe des Bildausschnitts */
  aspect: number;
  /** Herkunft & Lizenz (Pflicht) */
  source: string;
  license: string;
  attribution?: string;
  notes?: string;
}

const MESHY = {
  source: "KI-generiert mit Meshy (meshy.ai, Abo des Betreibers), gerendert im DEAL-NIVO-Studio (three.js, eigenes Licht-Setup)",
  license: "Nutzung gemäß Meshy-Nutzungsbedingungen für zahlende Abonnenten (kommerzielle Nutzung) – vom Betreiber im Meshy-Konto zu bestätigen",
};

export const SHOWCASE: ShowcaseAsset[] = [
  { key: "car", category: "vehicle", label: "Fahrzeuge", alt: "Dunkle Premium-Sportlimousine in Heckansicht (Symbolbild)", src: "/showcase/car", aspect: 1, ...MESHY, notes: "Generisches Fahrzeug, kein reales Modell; Front mit Emblem bewusst nicht im Bild." },
  { key: "phone", category: "electronics", label: "Smartphones", alt: "Smartphone mit Glasrückseite und Kameramodul (Symbolbild)", src: "/showcase/phone", aspect: 1, ...MESHY },
  { key: "watch", category: "watches_jewelry", label: "Uhren", alt: "Zweifarbige Taucheruhr mit blauem Zifferblatt (Symbolbild)", src: "/showcase/watch", aspect: 1, ...MESHY, notes: "Fantasie-Schriftzug auf dem Zifferblatt, keine echte Marke." },
  { key: "jacket", category: "fashion", label: "Mode", alt: "Gesteppte Daunenjacke auf Büste (Symbolbild)", src: "/showcase/jacket", aspect: 1, ...MESHY },
  { key: "controller", category: "gaming_collectibles", label: "Gaming", alt: "Gaming-Controller (Symbolbild)", src: "/showcase/controller", aspect: 1, ...MESHY, notes: "Tastensymbole per scripts/neutralize-texture.mjs entfernt." },
  { key: "sneaker", category: "other", label: "Weitere", alt: "Weißer Leder-Sneaker (Symbolbild)", src: "/showcase/sneaker", aspect: 1, ...MESHY },
];

export const showcaseFor = (c: Category) => SHOWCASE.find((a) => a.category === c) ?? SHOWCASE[SHOWCASE.length - 1];
