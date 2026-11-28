import Link from "next/link";
import { SHOWCASE } from "@/lib/showcase/assets";
import { ShowcaseImage } from "./showcase-image";

const TEXT: Record<string, string> = {
  car: "Preis, Historie, Schwachstellen",
  phone: "Akku, Sperren, Echtheit",
  watch: "Referenz, Papiere, Fälschungsmerkmale",
  jacket: "Echtheit, Zustand, Größe",
  controller: "Funktion, Zubehör, Preis",
  sneaker: "Zustand, Preis, Risiken",
};

/** Kategorie-Kacheln mit Renderings statt Live-3D (leicht und scharf). */
export function CategoryTiles() {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {SHOWCASE.map((a) => (
        <li key={a.key}>
          <Link href="/check" className="group flex h-full items-center gap-2.5 rounded-2xl border border-border bg-surface p-2.5 pr-3 transition-colors duration-200 hover:border-border-strong hover:bg-surface-2">
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-2 transition-colors group-hover:bg-surface-3">
              <ShowcaseImage asset={a} sizes="48px" className="scale-[1.15]" />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-medium">{a.label}</span>
              <span className="block truncate text-[11.5px] text-subtle">{TEXT[a.key]}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
