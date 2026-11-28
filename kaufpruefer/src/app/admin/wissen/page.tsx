import type { Metadata } from "next";
import Link from "next/link";
import { KnowledgeImport } from "@/components/admin/knowledge-import";
import { ProductForm, V5LimitsForm } from "@/components/admin/knowledge-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toggleFeatureAction } from "@/lib/admin/knowledge-actions";
import { requireAdmin } from "@/lib/auth/session";
import { FEATURE_DEFAULTS, FEATURE_LABELS, v5Limits, type FeatureKey } from "@/lib/config/features";
import { CATEGORY_LABELS } from "@/lib/domain/labels";
import type { Category } from "@/lib/domain/schemas";
import { SOURCE_CLASS_LABELS, type KnBrand, type KnEntry, type KnProduct, type KnSource } from "@/lib/knowledge/model";
import { findDuplicateProducts, knowledgeStats } from "@/lib/knowledge/service";
import { getStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { AdminCommunityTab, AdminFeedbackTab } from "@/components/admin/community-tabs";
import { EntryRow } from "@/components/admin/entry-row";

export const metadata: Metadata = { title: "Wissensdatenbank", robots: { index: false } };
export const dynamic = "force-dynamic";

const TABS = [
  ["uebersicht", "Übersicht"],
  ["freigabe", "Freigabe"],
  ["produkte", "Produkte"],
  ["quellen", "Quellen"],
  ["import", "Import"],
  ["duplikate", "Duplikate"],
  ["community", "Community"],
  ["feedback", "KI-Feedback"],
] as const;

export default async function KnowledgeAdminPage({ searchParams }: PageProps<"/admin/wissen">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = (typeof sp.tab === "string" ? sp.tab : "uebersicht") as (typeof TABS)[number][0];
  const q = typeof sp.q === "string" ? sp.q : "";
  const store = getStore();
  const cfg = await store.getConfig();

  let body: React.ReactNode = null;
  if (tab === "uebersicht") {
    const [s, lim] = await Promise.all([knowledgeStats(), v5Limits()]);
    body = (
      <div className="space-y-6">
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Produkte", s.products, `${s.unverifiedProducts} ungeprüft`],
            ["Varianten", s.variants],
            ["Quellen", s.sources],
            ["Freigegeben", s.approved, `${s.reviewDue} Überprüfung fällig`],
            ["Prüfung ausstehend", s.pending, `${s.aiPending} KI-Vorschläge`],
            ["Abgelehnt", s.rejected],
            ["Veraltet", s.outdated],
          ].map(([l, v, sub]) => (
            <Card key={String(l)} className="p-4">
              <p className="text-xs text-muted">{l}</p>
              <p className="tabular mt-1 text-2xl font-semibold">{v}</p>
              {sub != null && <p className="text-xs text-muted">{sub}</p>}
            </Card>
          ))}
        </section>
        <Card className="p-5">
          <h2 className="font-semibold">Funktionen (Feature-Flags)</h2>
          <ul className="mt-3 divide-y divide-border">
            {(Object.keys(FEATURE_DEFAULTS) as FeatureKey[]).map((k) => {
              const on = cfg.features?.[k] ?? FEATURE_DEFAULTS[k];
              return (
                <li key={k} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>{FEATURE_LABELS[k]}</span>
                  <form action={toggleFeatureAction}>
                    <input type="hidden" name="key" value={k} />
                    <Button size="sm" variant={on ? "primary" : "outline"}>{on ? "Aktiv" : "Aus"}</Button>
                  </form>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Grenzen & Kostenkontrolle</h2>
          <div className="mt-3">
            <V5LimitsForm v={lim} />
          </div>
        </Card>
      </div>
    );
  } else if (tab === "freigabe") {
    const [queue, due] = await Promise.all([
      store.tList<KnEntry>("kn_entries", { eq: { status: "pending_review" }, order: { field: "createdAt", asc: false }, limit: 100 }),
      store.tList<KnEntry>("kn_entries", { eq: { status: "approved" }, lte: { reviewDueAt: new Date().toISOString() }, limit: 50 }),
    ]);
    const pids = [...new Set([...queue, ...due].map((e) => e.productId))];
    const products = new Map((pids.length ? await store.tList<KnProduct>("kn_products", { in: { id: pids } }) : []).map((p) => [p.id, p]));
    body = (
      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="font-semibold">Prüfwarteschlange ({queue.length})</h2>
          <p className="mt-1 text-xs text-muted">KI-Vorschläge und Community-Meldungen lassen sich erst freigeben, wenn eine überprüfbare Quelle hinterlegt und die Herkunft angepasst wurde (Eintrag öffnen).</p>
          {queue.length ? <ul className="mt-2 divide-y divide-border">{queue.map((e) => <EntryRow key={e.id} e={e} product={products.get(e.productId)} back="/admin/wissen?tab=freigabe" />)}</ul> : <p className="mt-3 text-sm text-muted">Nichts zu prüfen.</p>}
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Erneute Überprüfung fällig ({due.length})</h2>
          {due.length ? <ul className="mt-2 divide-y divide-border">{due.map((e) => <EntryRow key={e.id} e={e} product={products.get(e.productId)} back="/admin/wissen?tab=freigabe" />)}</ul> : <p className="mt-3 text-sm text-muted">Keine.</p>}
        </Card>
      </div>
    );
  } else if (tab === "produkte") {
    const [products, brands] = await Promise.all([
      store.tList<KnProduct>("kn_products", { search: q ? { q, fields: ["displayName", "family", "generation", "aliases", "modelNumbers"] } : undefined, order: { field: "displayName" }, limit: 200 }),
      store.tList<KnBrand>("kn_brands", { limit: 2000 }),
    ]);
    const brandName = new Map(brands.map((b) => [b.id, b.name]));
    body = (
      <div className="space-y-6">
        <Card className="p-5">
          <form className="flex gap-2">
            <input type="hidden" name="tab" value="produkte" />
            <Input name="q" defaultValue={q} placeholder="Produkt suchen, z. B. 320d, F31, iPhone 15" />
            <Button variant="outline">Suchen</Button>
          </form>
          <ul className="mt-3 divide-y divide-border text-sm">
            {products.filter((p) => !p.mergedInto).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/admin/wissen/produkt/${p.id}`} className="min-w-0 truncate font-medium hover:underline">{p.displayName}</Link>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                  {CATEGORY_LABELS[p.category as Category]} · {brandName.get(p.brandId)}
                  {p.productionFrom ? ` · ${p.productionFrom}–${p.productionTo ?? "heute"}` : ""}
                  <Badge tone={p.verified ? "good" : "warn"}>{p.verified ? "geprüft" : p.origin === "auto" ? "automatisch" : "ungeprüft"}</Badge>
                </span>
              </li>
            ))}
            {!products.length && <li className="py-3 text-muted">Keine Produkte gefunden.</li>}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Neues Produkt</h2>
          <ProductForm />
        </Card>
      </div>
    );
  } else if (tab === "quellen") {
    const sources = await store.tList<KnSource>("kn_sources", { search: q ? { q, fields: ["title", "publisher", "url"] } : undefined, order: { field: "createdAt", asc: false }, limit: 200 });
    body = (
      <Card className="p-5">
        <form className="flex gap-2">
          <input type="hidden" name="tab" value="quellen" />
          <Input name="q" defaultValue={q} placeholder="Quelle suchen" />
          <Button variant="outline">Suchen</Button>
        </form>
        <ul className="mt-3 divide-y divide-border text-sm">
          {sources.map((s) => (
            <li key={s.id} className="py-2.5">
              <p className="font-medium">{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">{s.title}</a> : s.title}</p>
              <p className="text-xs text-muted">{SOURCE_CLASS_LABELS[s.sourceClass]}{s.publisher ? ` · ${s.publisher}` : ""}{s.publishedAt ? ` · veröffentlicht ${s.publishedAt}` : ""} · erfasst {s.createdAt.slice(0, 10)}{s.license ? ` · ${s.license}` : ""}</p>
            </li>
          ))}
          {!sources.length && <li className="py-3 text-muted">Noch keine Quellen. Quellen entstehen beim Anlegen oder Importieren von Einträgen.</li>}
        </ul>
      </Card>
    );
  } else if (tab === "import") {
    body = (
      <Card className="p-5">
        <h2 className="mb-3 font-semibold">CSV-/JSON-Import</h2>
        <KnowledgeImport />
      </Card>
    );
  } else if (tab === "duplikate") {
    const dups = await findDuplicateProducts();
    body = (
      <Card className="p-5">
        <h2 className="font-semibold">Mögliche doppelte Produkte</h2>
        <p className="mt-1 text-xs text-muted">Gleiche Marke, Familie und Generation. Zusammenführen verschiebt Einträge und Varianten. Doppelte Einträge zeigt die jeweilige Produktseite.</p>
        <ul className="mt-3 divide-y divide-border text-sm">
          {dups.map(({ a, b }) => (
            <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
              <span>
                <Link href={`/admin/wissen/produkt/${b.id}`} className="hover:underline">{b.displayName}</Link> ↔ <Link href={`/admin/wissen/produkt/${a.id}`} className="hover:underline">{a.displayName}</Link>
              </span>
              <Link href={`/admin/wissen/produkt/${b.id}#zusammenfuehren`} className="text-xs text-accent">prüfen</Link>
            </li>
          ))}
          {!dups.length && <li className="py-3 text-muted">Keine Duplikate gefunden.</li>}
        </ul>
      </Card>
    );
  } else if (tab === "community") body = <AdminCommunityTab />;
  else if (tab === "feedback") body = <AdminFeedbackTab />;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <Link href="/admin" className="text-sm text-muted hover:text-foreground">← Administration</Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Wissensdatenbank & V5-Funktionen</h1>
        <p className="mt-1 text-sm text-muted">Nur freigegebene Einträge mit Quelle erscheinen in Kaufberichten. KI-Vorschläge bleiben bis zur Prüfung unsichtbar.</p>
      </div>
      <nav className="flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin/wissen?tab=${k}`} className={cn("rounded-full px-3 py-1.5 text-sm ring-1 ring-border", tab === k ? "bg-accent font-semibold text-accent-fg ring-accent" : "bg-surface hover:bg-surface-2")}>
            {l}
          </Link>
        ))}
      </nav>
      {body}
    </div>
  );
}
