import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EntryForm } from "@/components/admin/knowledge-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/misc";
import { reviewEntryAction } from "@/lib/admin/knowledge-actions";
import { requireAdmin } from "@/lib/auth/session";
import { ENTRY_STATUS_LABELS, SOURCE_CLASS_LABELS, type KnEntry, type KnProduct, type KnSource, type KnVariant } from "@/lib/knowledge/model";
import { entryHistory } from "@/lib/knowledge/service";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Eintrag – Wissensdatenbank", robots: { index: false } };
export const dynamic = "force-dynamic";

const ACTIONS: Record<string, string> = { created: "angelegt", updated: "geändert", approved: "freigegeben", rejected: "abgelehnt", outdated: "als veraltet markiert", imported: "importiert" };

export default async function EntryAdminPage({ params, searchParams }: PageProps<"/admin/wissen/eintrag/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const store = getStore();
  const e = await store.tGet<KnEntry>("kn_entries", id);
  if (!e) notFound();
  const [p, variants, sources, hist] = await Promise.all([
    store.tGet<KnProduct>("kn_products", e.productId),
    store.tList<KnVariant>("kn_variants", { eq: { productId: e.productId } }),
    store.tList<KnSource>("kn_sources", { order: { field: "createdAt", asc: false }, limit: 300 }),
    entryHistory(id),
  ]);
  const src = sources.find((s) => s.id === e.sourceId);
  const back = `/admin/wissen/eintrag/${id}`;
  const decide = (decision: string, label: string, variant: "primary" | "outline" = "outline", disabled = false) => (
    <form action={reviewEntryAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <input type="hidden" name="back" value={back} />
      <Button size="sm" variant={variant} disabled={disabled}>{label}</Button>
    </form>
  );
  const blocked = !e.sourceId || e.sourceClass === "ai_suggestion" || e.sourceClass === "community_unverified";
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <Link href={p ? `/admin/wissen/produkt/${p.id}` : "/admin/wissen"} className="text-sm text-muted hover:text-foreground">← {p?.displayName ?? "Wissensdatenbank"}</Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">{e.title}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge>{ENTRY_STATUS_LABELS[e.status]}</Badge> {SOURCE_CLASS_LABELS[e.sourceClass]} · Version {e.version} · erfasst {e.collectedAt.slice(0, 10)}
          {e.reviewedAt ? ` · geprüft ${e.reviewedAt.slice(0, 10)} von ${e.reviewedBy}` : ""}
          {e.reviewDueAt ? ` · nächste Prüfung ${e.reviewDueAt.slice(0, 10)}` : ""}
        </p>
      </div>
      {typeof sp.fehler === "string" && <Alert tone="bad">{sp.fehler}</Alert>}
      {blocked && e.status === "pending_review" && (
        <Alert tone="warn">Freigabe erst möglich, wenn eine überprüfbare Quelle hinterlegt und die Herkunft auf „Offiziell“, „Fachquelle“ oder „Verifizierte Community-Erfahrung“ gesetzt ist.</Alert>
      )}
      <div className="flex flex-wrap gap-2">
        {e.status !== "approved" && decide("approved", "Freigeben", "primary", blocked)}
        {e.status !== "rejected" && decide("rejected", "Ablehnen")}
        {e.status === "approved" && decide("outdated", "Als veraltet markieren")}
      </div>
      {src && (
        <Card className="p-4 text-sm">
          Quelle: {src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{src.title}</a> : src.title} · {SOURCE_CLASS_LABELS[src.sourceClass]}
          {src.publishedAt ? ` · ${src.publishedAt}` : ""}
        </Card>
      )}
      <Card className="p-5">
        <h2 className="mb-3 font-semibold">Bearbeiten</h2>
        <EntryForm productId={e.productId} entry={e} variants={variants} sources={sources} />
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">Versionshistorie</h2>
        <ul className="mt-2 divide-y divide-border text-sm">
          {hist.map((h) => (
            <li key={h.id} className="py-2">
              v{h.version} {ACTIONS[h.action] ?? h.action} · {new Date(h.at).toLocaleString("de-DE")} · {h.actor}
              {h.snapshot.title && h.snapshot.title !== e.title ? <span className="text-muted"> · Titel damals: „{h.snapshot.title}“</span> : null}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
