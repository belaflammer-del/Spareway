import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EntryForm, ProductForm } from "@/components/admin/knowledge-forms";
import { EntryRow } from "@/components/admin/entry-row";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { addVariantAction, deleteVariantAction, mergeProductAction } from "@/lib/admin/knowledge-actions";
import { requireAdmin } from "@/lib/auth/session";
import type { KnBrand, KnEntry, KnProduct, KnSource, KnVariant } from "@/lib/knowledge/model";
import { findDuplicateEntries } from "@/lib/knowledge/service";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Produkt – Wissensdatenbank", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ProductAdminPage({ params }: PageProps<"/admin/wissen/produkt/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const store = getStore();
  const p = await store.tGet<KnProduct>("kn_products", id);
  if (!p) notFound();
  const [brand, variants, entries, sources, siblings, dups] = await Promise.all([
    store.tGet<KnBrand>("kn_brands", p.brandId),
    store.tList<KnVariant>("kn_variants", { eq: { productId: id }, order: { field: "name" } }),
    store.tList<KnEntry>("kn_entries", { eq: { productId: id }, order: { field: "createdAt", asc: false }, limit: 300 }),
    store.tList<KnSource>("kn_sources", { order: { field: "createdAt", asc: false }, limit: 300 }),
    store.tList<KnProduct>("kn_products", { eq: { brandId: p.brandId, category: p.category }, limit: 300 }),
    findDuplicateEntries(id),
  ]);
  const back = `/admin/wissen/produkt/${id}`;
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <Link href="/admin/wissen?tab=produkte" className="text-sm text-muted hover:text-foreground">← Produkte</Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{p.displayName}</h1>
        {p.mergedInto && <p className="mt-1 text-sm text-warn">Zusammengeführt in <Link className="underline" href={`/admin/wissen/produkt/${p.mergedInto}`}>anderes Produkt</Link>.</p>}
        <p className="mt-1 text-xs text-muted">Herkunft: {p.origin === "auto" ? "automatisch aus einer Analyse (bitte prüfen)" : p.origin === "import" ? "Import" : "Admin"} · Schlüssel {p.normKey}</p>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 font-semibold">Produktdaten</h2>
        <ProductForm product={p} brandName={brand?.name} />
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold">Modellvarianten ({variants.length})</h2>
        <p className="mt-1 text-xs text-muted">Varianten trennen z. B. Motorisierungen, Speichergrößen oder Referenzen. Variantengebundenes Wissen erscheint nur bei eindeutiger Zuordnung.</p>
        <ul className="mt-3 divide-y divide-border text-sm">
          {variants.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                <b>{v.name}</b>
                {v.code ? ` · ${v.code}` : ""}
                {v.productionFrom ? ` · ${v.productionFrom}–${v.productionTo ?? "heute"}` : ""}
                {v.aliases.length ? <span className="text-muted"> · {v.aliases.join(", ")}</span> : null}
              </span>
              <form action={deleteVariantAction}>
                <input type="hidden" name="id" value={v.id} />
                <input type="hidden" name="productId" value={id} />
                <Button size="sm" variant="ghost">Entfernen</Button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addVariantAction} className="mt-3 grid gap-2 sm:grid-cols-6">
          <input type="hidden" name="productId" value={id} />
          <Input name="name" placeholder="Name, z. B. 320d" required className="sm:col-span-2" />
          <Input name="code" placeholder="Code, z. B. B47D20" />
          <Input name="productionFrom" placeholder="ab" />
          <Input name="productionTo" placeholder="bis" />
          <Input name="storageGb" placeholder="GB" />
          <Input name="aliases" placeholder="Alternative Bezeichnungen (; getrennt)" className="sm:col-span-5" />
          <Button variant="outline">Hinzufügen</Button>
        </form>
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold">Wissenseinträge ({entries.length})</h2>
        <ul className="mt-2 divide-y divide-border">{entries.map((e) => <EntryRow key={e.id} e={e} back={back} />)}</ul>
        {dups.length > 0 && (
          <div className="mt-4 rounded-xl border border-warn/40 bg-warn-soft/30 p-3 text-sm">
            <p className="font-semibold">Mögliche Duplikate</p>
            <ul className="mt-1 space-y-1 text-xs">
              {dups.map((d) => (
                <li key={d.a.id + d.b.id}>„{d.a.title}“ ↔ „{d.b.title}“ ({Math.round(d.similarity * 100)} %)</li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 font-semibold">Neuer Wissenseintrag</h2>
        <EntryForm productId={id} variants={variants} sources={sources} />
      </Card>

      <Card id="zusammenfuehren" className="p-5">
        <h2 className="font-semibold">Duplikat zusammenführen</h2>
        <p className="mt-1 text-xs text-muted">Verschiebt Einträge und Varianten dieses Produkts in das gewählte Produkt.</p>
        <form action={mergeProductAction} className="mt-3 flex gap-2">
          <input type="hidden" name="from" value={id} />
          <Select name="into" defaultValue="">
            <option value="" disabled>Zielprodukt wählen</option>
            {siblings.filter((x) => x.id !== id && !x.mergedInto).map((x) => (
              <option key={x.id} value={x.id}>{x.displayName}</option>
            ))}
          </Select>
          <Button variant="outline">Zusammenführen</Button>
        </form>
      </Card>
    </div>
  );
}
