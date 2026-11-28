/**
 * Generische Tabellen-Schicht für die V5-Bereiche (Wissensdatenbank, Deal Finder,
 * Community). Zeilen haben camelCase-Schlüssel; Supabase wandelt Spaltennamen
 * automatisch in snake_case um (nur oberste Ebene – JSONB-Inhalte bleiben unverändert).
 */
export type TableName =
  | "kn_brands"
  | "kn_products"
  | "kn_variants"
  | "kn_sources"
  | "kn_entries"
  | "kn_entry_history"
  | "finder_searches"
  | "finder_seen"
  | "finder_marks"
  | "community_reports"
  | "ai_feedback";

export type Scalar = string | number | boolean | null;

export interface TableQuery {
  /** Gleichheit (null = IS NULL) */
  eq?: Record<string, Scalar>;
  /** Wert in Liste */
  in?: Record<string, Scalar[]>;
  /** Array-Spalte enthält Wert */
  contains?: Record<string, string>;
  gte?: Record<string, string | number>;
  lte?: Record<string, string | number>;
  /** Teilstring-Suche (ODER über die Felder), groß/klein egal */
  search?: { q: string; fields: string[] };
  order?: { field: string; asc?: boolean };
  limit?: number;
  offset?: number;
}

export interface TableStore {
  tInsert<T extends { id: string }>(table: TableName, row: T): Promise<T>;
  /** Aktualisiert eine Zeile; `guard` schränkt zusätzlich ein (z. B. userId). */
  tUpdate<T extends { id: string }>(table: TableName, id: string, patch: Partial<T>, guard?: Record<string, Scalar>): Promise<T | null>;
  tGet<T extends { id: string }>(table: TableName, id: string): Promise<T | null>;
  tList<T>(table: TableName, q?: TableQuery): Promise<T[]>;
  tCount(table: TableName, q?: TableQuery): Promise<number>;
  tDelete(table: TableName, eq: Record<string, Scalar>): Promise<number>;
}

/** Suchbegriff für Datenbankfilter entschärfen (keine Filter-Syntax, keine Wildcards). */
export function safeSearchTerm(q: string): string {
  return q
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} .\-/]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Lokale Auswertung einer TableQuery (Lokalmodus & Tests). */
export function matchesQuery(row: Record<string, unknown>, q: TableQuery = {}): boolean {
  for (const [k, v] of Object.entries(q.eq ?? {})) if ((row[k] ?? null) !== v) return false;
  for (const [k, vs] of Object.entries(q.in ?? {})) if (!vs.includes((row[k] ?? null) as Scalar)) return false;
  for (const [k, v] of Object.entries(q.contains ?? {})) if (!Array.isArray(row[k]) || !(row[k] as unknown[]).includes(v)) return false;
  for (const [k, v] of Object.entries(q.gte ?? {})) if (row[k] == null || (row[k] as string | number) < v) return false;
  for (const [k, v] of Object.entries(q.lte ?? {})) if (row[k] == null || (row[k] as string | number) > v) return false;
  if (q.search) {
    const term = safeSearchTerm(q.search.q).toLowerCase();
    if (term) {
      const hay = q.search.fields
        .map((f) => row[f])
        .flatMap((v) => (Array.isArray(v) ? v : [v]))
        .filter((v) => v != null)
        .join(" ")
        .toLowerCase();
      if (!term.split(" ").every((t) => hay.includes(t))) return false;
    }
  }
  return true;
}

export function applyQuery<T>(rows: T[], q: TableQuery = {}): T[] {
  let out = rows.filter((r) => matchesQuery(r as Record<string, unknown>, q));
  if (q.order) {
    const { field, asc = true } = q.order;
    out = [...out].sort((a, b) => {
      const x = (a as Record<string, unknown>)[field] as string | number | undefined;
      const y = (b as Record<string, unknown>)[field] as string | number | undefined;
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
    });
  }
  const off = q.offset ?? 0;
  return out.slice(off, q.limit != null ? off + q.limit : undefined);
}

export const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
export const toCamel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
