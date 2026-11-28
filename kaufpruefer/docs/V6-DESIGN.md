# DEAL-NIVO V6 – Premium-Redesign: Abschlussbericht

Stand: 28.11.2026 · Sicherung des vorherigen Stands: Git-Tag `pre-v6-design` (lokal) bzw. Commit `59b3854`.

Designsprache: Premium Fintech × Futuristic AI × Luxury Minimalism. Schwarz/Gelb, dünne Linien, ruhige Flächen, gezielte Wow-Momente (Produktbühne, Signature Scan, Score-Reveal).

## 1. Designsystem (`src/app/globals.css`, `src/components/ui/*`)

- **Farb-Tokens** zentral, Dunkel- und Hellmodus eigenständig abgestimmt:
  - Dunkel: `#08090B` / `#0E1013` / `#14161A` / `#1B1D22`, Linien `#22252A`/`#292C32`, Text `#F5F5F7`/`#A1A1AA`/`#71717A`
  - NIVO Yellow `#FFE33D`, Hover `#F4D52B`
  - Status: positiv `#4ADE80`, Warnung `#FBBF24`, erhöhtes Risiko `#FB923C`, kritisch `#F87171`, Info `#60A5FA`
  - Hellmodus: Off-White `#F6F6F3`, dunklere Statusfarben für Kontrast
  - Gelb als Schrift auf Hell automatisch kontraststark (`--accent-ink`), Markenzeile als Textmarker
- **Typografie:** Geist (SIL Open Font License, kommerziell frei nutzbar), Stufen `.t-hero`/`.t-page`/`.t-section`/`.t-label`, tabellarische Ziffern (`.tabular`)
- **Linien & Flächen:** 1-px-Konturen, Struktur über Tonwerte, keine Schatten im Dunkelmodus, Radien 10/12/16/22 px
- **Bewegung:** `--ease-out`, 140/200/300 ms, Federn für Navigation und Sheets, `prefers-reduced-motion` überall berücksichtigt
- **Ebenen:** Header 40, Navigation 50, Sheets 60, Scan 65
- **Komponenten:** Button (inkl. `loading`), IconButton, Input/Textarea/Select (Fokus- und Fehlerzustand), Badge (inkl. `risk`), Card + SectionHeader, Alert, BottomSheet, Skeleton, EmptyState

## 2. Neue bzw. überarbeitete Komponenten

| Komponente | Datei |
|---|---|
| AppHeader (kompakt, Safe Area, Glas) | `components/layout/site-header.tsx` |
| DesktopNav mit gleitendem Aktiv-Indikator (ab 1024 px) | `components/layout/desktop-nav.tsx` |
| FloatingNavigation (Start · Finder · Prüfen · Berichte · Konto, Glas, blendet bei Tastatur aus) | `components/layout/bottom-nav.tsx` |
| Menü als Bottom Sheet (Beispiele, Vergleichen, Button, Preise, Konto, Abmelden) | `components/layout/mobile-nav.tsx` |
| ProductShowcase / ShowcaseImage / Asset-Register | `components/home/product-showcase.tsx`, `showcase-image.tsx`, `lib/showcase/assets.ts` |
| HeroInput („Deal analysieren“) | `components/home/hero-input.tsx` |
| CategoryTiles (Renderings statt Live-3D) | `components/home/category-tiles.tsx` |
| SignatureScan + ProgressRing | `components/check/signature-scan.tsx` |
| Echter Analysefortschritt (Server) | `lib/pipeline/progress.ts`, `app/api/analyses/progress/route.ts` |
| DealScore (Ring, Reveal), ScoreBox | `components/report/score-ring.tsx` |
| PriceRangeIndicator | `components/report/price-scale.tsx` |
| ShareResult + Grafik-Route (9:16, 4:5, 1:1) | `components/share/share-result.tsx`, `app/api/share-image/route.tsx` |
| WalletCard, AccountNav/AccountList | `components/dashboard/wallet-card.tsx`, `account-nav.tsx`, `lib/account-nav.ts` |
| Finder: Filter-Chips + Bottom Sheet | `components/finder/finder-view.tsx` |
| Verhandlung: Schnellaktionen, Chat-/Einschätzungs-Trennung | `components/akte/negotiation-card.tsx` |

## 3. Überarbeitete Seiten

Startseite, Prüfen (Scan), Kaufbericht (Kopf, Score, drei Kennzahlen, Preisbereich, Teilen), Kaufakte („Nächster Schritt“), Deal Finder, Verhandlungsassistent, Dashboard (Begrüßung, Wallet, Ersparnis, Kennzahlen, Kontoliste), Token-Wallet, Preise (kompakte Liste, Preis pro Check), Berichtsliste (leerer Zustand), Einstellungen. Die übrigen Seiten übernehmen das neue Designsystem automatisch über die Tokens und Basiskomponenten.

## 4. Animationen

- **Produktbühne:** Wechsel alle 6 s (Überblendung mit Unschärfe), langsames Schweben, ein Scan-Strich je Wechsel, Parallax per Maus am Desktop. Pausiert außerhalb des Sichtbereichs und in Hintergrund-Tabs, bei reduzierter Bewegung kein automatischer Wechsel.
- **Signature Scan:** Produktbild (Inseratsfoto oder Symbolbild), Scan-Ecken und -Linie, Fortschrittsring. Die Phasen stammen ausschließlich aus dem Pipeline-Protokoll; fehlende Daten erscheinen als „eingeschränkt“, „ohne KI-Bildanalyse“ oder „zu wenige Vergleichsdaten“. Es gibt keine Zeitsimulation und keine künstliche Wartezeit.
- **Deal-Score-Reveal** (nur direkt nach einer Analyse, `?reveal=1`): Ring füllt sich, Zahl zählt hoch, Urteil, dann Preis/Risiko/Datenqualität gestaffelt, Fazit. Etwa 1 s, Werte sofort im DOM.
- **Navigation/Sheets/Buttons:** Feder-Indikatoren, Drück-Rückmeldung (0,97), Sheets von unten (Spring), Skeleton beim Laden.

## 5. Technologien

Bestehend: Next.js 16, React 19, Tailwind v4, motion, lucide. Neu genutzt: `next/og` (Ergebnisgrafik), Playwright/three.js nur offline zum Rendern der Produktbilder, sharp (AVIF/WebP). Keine neue Animationsbibliothek.

## 6. Assets & Lizenzen

| Asset | Quelle | Lizenz / Nutzung | Hinweise |
|---|---|---|---|
| `public/showcase/{car,phone,watch,jacket,controller,sneaker}-{720,1280}.{avif,webp}` | KI-generiert mit Meshy (Abo des Betreibers), gerendert im DEAL-NIVO-Studio (three.js, eigenes Licht) | Nutzung gemäß Meshy-Bedingungen für zahlende Abonnenten. **Vom Betreiber im Meshy-Konto bzw. in den aktuellen Meshy-AGB zu bestätigen.** Keine Namensnennung vorgesehen (zu bestätigen). | Generische Designs, keine Markenlogos. Fahrzeug von hinten gerendert (Front-Emblem nicht im Bild). Uhr mit Fantasie-Schriftzug. Controller-Tastensymbole entfernt. |
| `public/models/controller.glb` | wie oben | wie oben | Ersetzt: Die alte Fassung enthielt PlayStation-ähnliche Tastensymbole. Bereinigt mit `scripts/neutralize-texture.mjs`. |
| Schrift Geist | Vercel | SIL Open Font License 1.1 | kommerziell frei |
| Icons | lucide | ISC-Lizenz | — |

**Fehlende hochwertige Assets:**
- Ein wirklich fotorealistisches Fahrzeugmodell (Lack, Spaltmaße) und ein lizenziertes BMW-3er-Modell. Es wurde kein BMW-Modell verwendet, weil keines mit nachgewiesenen Nutzungsrechten vorlag.
- Die KI-Modelle zeigen bei genauem Hinsehen leicht unruhige Oberflächen.
- Professionelle Blender-Renderings oder lizenzierte Studio-Fotos würden die Bühne weiter aufwerten.

## 7. Assets austauschen (Anleitung)

1. Rendering mit transparentem Hintergrund erzeugen, quadratisch, ab 1400 px (Blender: Film → Transparent; oder Studio-Skript).
2. Optimieren:
   ```
   node -e 'const s=require("sharp");for(const w of [720,1280]){const b=s("in.png").resize({width:w,height:w,fit:"contain",background:{r:0,g:0,b:0,alpha:0}});b.clone().webp({quality:80,alphaQuality:90}).toFile(`public/showcase/NAME-${w}.webp`);b.clone().avif({quality:55}).toFile(`public/showcase/NAME-${w}.avif`)}'
   ```
3. Eintrag in `src/lib/showcase/assets.ts` mit Quelle und Lizenz anlegen. Ohne geklärte Lizenz kein Eintrag.
4. Optional echtes 3D-Modell: GLB nach `public/models/` (`node scripts/optimize-glb.mjs in.glb public/models/NAME.glb 1 512`), Name in `components/home/model-choice.ts` ergänzen.
5. Logos oder Symbole in Texturen entfernen: `node scripts/neutralize-texture.mjs in.glb out.glb`.

## 8. Gemessene Performance

Startseite, iPhone-13-Emulation, 4× CPU-Drosselung, 9 Mbit/s bei 60 ms Latenz, Median aus 3 Läufen, lokaler Produktions-Build:

| Messwert | Vorher (`pre-v6-design`) | Nachher |
|---|---|---|
| Largest Contentful Paint | 1.168 ms | **892 ms** (−24 %) |
| First Contentful Paint | 464 ms | 548 ms (+84 ms) |
| Cumulative Layout Shift | 0 | 0,011 |
| Übertragene Daten | 624 KB | 574 KB |
| JavaScript | 452 KB | **238 KB** (−47 %) |

Ursache für das geringere JavaScript: Die Startseite lädt kein three.js mehr. Echtes 3D gibt es nur noch im Bericht-Symbolbild, und dort wird es nachgeladen. Die Messung erfolgte lokal, nicht auf Render; die Werte im Produktivbetrieb hängen vom Hosting ab.

## 9. Tests

- 188 automatische Tests bestanden (1 übersprungen), neu: Fortschrittsableitung (3).
- Build erfolgreich, TypeScript fehlerfrei.
- Überlaufprüfung: 13 Seiten in den Breiten 320, 375, 390, 430, 768, 1024 und 1440 px, kein horizontaler Überlauf (nach Korrekturen bei 320 und 768 px).
- Fehlerprüfung: 18 Seiten inkl. Admin, alle Status 200, keine JavaScript- oder Konsolenfehler, Menü-Sheet funktioniert.
- Durchläufe: Kaufcheck bis zum Score-Reveal (Text-Modus), Admin-Import mit Duplikatsperre, Deal Finder (Filter-Chips), Verhandlung (Start, gesendet, Verkäuferantwort), Community-Karte.
- Dunkel- und Hellmodus geprüft (Startseite, Bericht, Dashboard).
- Vorher-/Nachher-Screenshots: liegen in der Arbeitsumgebung (nicht im Repository).

## 10. Einschränkungen

- Der Bericht bleibt am Desktop einspaltig (max. ca. 670 px), aus Gründen der Lesbarkeit. Ein mehrspaltiges Desktop-Layout wäre ein nächster Schritt.
- Der Analysefortschritt wird im Speicher der Server-Instanz geführt. Bei mehreren Instanzen zeigt der Scan bis zum Ende nur die erste Phase; der Bericht ist davon unabhängig.
- Ohne KI (lokaler Modus) erkennt der Textimport Titel und Preis nur eingeschränkt. Das betrifft nicht die Live-Umgebung mit OpenAI.
- Vibration und `navigator.share` mit Dateien hängen vom Browser ab; auf iOS ist Vibrieren nicht möglich.
- Asset-Lizenz (Meshy) ist vom Betreiber zu bestätigen, siehe oben.

## 11. Bestehende Funktionen

Alle Funktionen sind erhalten: Kaufcheck, Schnellcheck, Berichte, PDF, Verkäuferprüfung, Vergleich, Kaufakte (Chat, Besichtigung, Kosten, Bildabgleich, Beobachtung), Wissensdatenbank, Deal Finder, Verhandlung, Community, Konto, Wallet, Admin.

Preise, Token-Logik, Stripe und Geschäftslogik sind unverändert. Die Beispielberichte bleiben über Startseite, Menü und Desktop-Navigation erreichbar.

Einzige fachliche Ergänzung: Die Pipeline meldet ihre Schritte zusätzlich an die Fortschrittsanzeige.
