"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { saveEntryAction, saveProductAction, saveV5LimitsAction } from "@/lib/admin/knowledge-actions";
import { ENTRY_TYPE_LABELS, ENTRY_TYPES, SOURCE_CLASS_LABELS, SOURCE_CLASSES, type KnEntry, type KnProduct, type KnSource, type KnVariant } from "@/lib/knowledge/model";

function Field({ name, label, defaultValue, type = "text", placeholder, wide }: { name: string; label: string; defaultValue?: string | number; type?: string; placeholder?: string; wide?: boolean }) {
  return (
    <div className={`grid gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue ?? ""} placeholder={placeholder} />
    </div>
  );
}

function State({ state }: { state: { error?: string; ok?: boolean; message?: string } }) {
  if (state.error) return <Alert tone="bad">{state.error}</Alert>;
  if (state.ok) return <Alert tone="good">{state.message ?? "Gespeichert."}</Alert>;
  return null;
}

export function V5LimitsForm({ v }: { v: Record<string, number> }) {
  const [state, action, pending] = useActionState(saveV5LimitsAction, {});
  const F: [string, string][] = [
    ["finderSearchesPerDay", "Deal Finder: Suchen je Nutzer/Tag"],
    ["finderAiParsesPerDay", "Deal Finder: KI-Auswertungen je Nutzer/Tag"],
    ["finderSavedSearchesPerUser", "Gespeicherte Suchaufträge je Nutzer"],
    ["finderRunIntervalHours", "Suchaufträge: Intervall (Stunden)"],
    ["negotiationDrafts", "Verhandlung: Nachrichtenentwürfe"],
    ["negotiationReplies", "Verhandlung: ausgewertete Verkäuferantworten"],
    ["negotiationUploads", "Verhandlung: Screenshot-Uploads"],
    ["negotiationAiCalls", "Verhandlung: KI-Aufrufe gesamt"],
    ["negotiationMaxUsd", "Verhandlung: max. KI-Kosten (USD)"],
    ["communityMinReports", "Community: Mindestanzahl unabhängiger Meldungen"],
  ];
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {F.map(([k, l]) => (
          <Field key={k} name={k} label={l} defaultValue={v[k]} />
        ))}
      </div>
      <State state={state} />
      <Button disabled={pending}>Speichern</Button>
    </form>
  );
}

export function ProductForm({ product, brandName }: { product?: KnProduct; brandName?: string }) {
  const [state, action, pending] = useActionState(saveProductAction, {});
  return (
    <form action={action} className="space-y-3">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {!product && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor="category">Kategorie</Label>
              <Select id="category" name="category" defaultValue="vehicle">
                <option value="vehicle">Fahrzeuge</option>
                <option value="electronics">Elektronik</option>
                <option value="watches_jewelry">Uhren & Schmuck</option>
                <option value="fashion">Mode</option>
                <option value="gaming_collectibles">Gaming</option>
                <option value="other">Sonstiges</option>
              </Select>
            </div>
            <Field name="brand" label="Marke" placeholder="z. B. BMW" />
            <Field name="parentBrand" label="Hersteller/Muttermarke (optional)" placeholder="z. B. Piaggio für Gilera" />
          </>
        )}
        {product && <p className="text-sm text-muted sm:col-span-2">Marke: {brandName}</p>}
        <Field name="family" label="Modellfamilie" defaultValue={product?.family} placeholder="z. B. 3er, iPhone 15 Pro" />
        <Field name="generation" label="Generation/Baureihe" defaultValue={product?.generation} placeholder="z. B. F31 – leer, wenn nicht zutreffend" />
        <Field name="bodyStyle" label="Bauform" defaultValue={product?.bodyStyle} placeholder="z. B. Touring" />
        <Field name="displayName" label="Anzeigename" defaultValue={product?.displayName} />
        <Field name="productionFrom" label="Produktion ab (Jahr)" defaultValue={product?.productionFrom} />
        <Field name="productionTo" label="Produktion bis (Jahr)" defaultValue={product?.productionTo} />
        <Field name="aliases" label="Alternative Bezeichnungen (; getrennt)" defaultValue={product?.aliases.join("; ")} wide />
        <Field name="modelNumbers" label="Modellnummern (; getrennt)" defaultValue={product?.modelNumbers.join("; ")} />
        <Field name="region" label="Region/Regionalvariante" defaultValue={product?.region} />
      </div>
      {product && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="verified" defaultChecked={product.verified} /> Katalogdaten geprüft
        </label>
      )}
      <State state={state} />
      <Button disabled={pending}>{product ? "Speichern" : "Produkt anlegen"}</Button>
    </form>
  );
}

export function EntryForm({ productId, entry, variants, sources }: { productId: string; entry?: KnEntry; variants: KnVariant[]; sources: KnSource[] }) {
  const [state, action, pending] = useActionState(saveEntryAction, {});
  const [newSource, setNewSource] = useState(!entry?.sourceId && sources.length === 0);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="productId" value={productId} />
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="entryType">Art</Label>
          <Select id="entryType" name="entryType" defaultValue={entry?.entryType ?? "weakness"}>
            {ENTRY_TYPES.map((t) => (
              <option key={t} value={t}>{ENTRY_TYPE_LABELS[t]}</option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="severity">Schwere</Label>
          <Select id="severity" name="severity" defaultValue={entry?.severity ?? "medium"}>
            <option value="low">gering</option>
            <option value="medium">mittel</option>
            <option value="high">hoch</option>
          </Select>
        </div>
        <Field name="title" label="Titel" defaultValue={entry?.title} wide />
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="detail">Beschreibung</Label>
          <Textarea id="detail" name="detail" rows={4} defaultValue={entry?.detail} />
        </div>
        <Field name="checkAdvice" label="Prüfhinweis für Käufer" defaultValue={entry?.checkAdvice} wide />
        <Field name="yearFrom" label="Betrifft Baujahre ab" defaultValue={entry?.yearFrom} />
        <Field name="yearTo" label="Betrifft Baujahre bis" defaultValue={entry?.yearTo} />
        <Field name="costMinEur" label="Kosten von (€, nur mit Quelle)" defaultValue={entry?.costMinEur} />
        <Field name="costMaxEur" label="Kosten bis (€)" defaultValue={entry?.costMaxEur} />
        <Field name="costNote" label="Kostenhinweis" defaultValue={entry?.costNote} wide />
        <div className="grid gap-1.5">
          <Label htmlFor="entrySourceClass">Herkunft</Label>
          <Select id="entrySourceClass" name="entrySourceClass" defaultValue={entry?.sourceClass ?? "expert"}>
            {SOURCE_CLASSES.map((c) => (
              <option key={c} value={c}>{SOURCE_CLASS_LABELS[c]}</option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="confidence">Vertrauensniveau</Label>
          <Select id="confidence" name="confidence" defaultValue={entry?.confidence ?? "medium"}>
            <option value="high">hoch</option>
            <option value="medium">mittel</option>
            <option value="low">niedrig</option>
          </Select>
        </div>
      </div>
      {variants.length > 0 && (
        <fieldset className="rounded-xl border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Betroffene Varianten (leer = alle)</legend>
          <div className="flex flex-wrap gap-3">
            {variants.map((v) => (
              <label key={v.id} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" name="variantIds" value={v.id} defaultChecked={entry?.variantIds.includes(v.id)} />
                {v.name}
                {v.code ? ` (${v.code})` : ""}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="rounded-xl border border-border p-3">
        <legend className="px-1 text-sm font-semibold">Quelle</legend>
        {!newSource && sources.length > 0 ? (
          <div className="grid gap-2">
            <Select name="sourceId" defaultValue={entry?.sourceId ?? ""}>
              <option value="">– keine –</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>{s.title}{s.publisher ? ` · ${s.publisher}` : ""}</option>
              ))}
            </Select>
            <button type="button" className="text-left text-xs text-muted underline" onClick={() => setNewSource(true)}>Neue Quelle erfassen</button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field name="sourceTitle" label="Titel der Quelle" />
            <Field name="sourceUrl" label="URL (https://…)" />
            <Field name="sourcePublisher" label="Herausgeber" />
            <Field name="publishedAt" label="Veröffentlicht (JJJJ-MM-TT)" />
            <div className="grid gap-1.5">
              <Label htmlFor="sourceClass">Quellenart</Label>
              <Select id="sourceClass" name="sourceClass" defaultValue="expert">
                {SOURCE_CLASSES.filter((c) => c !== "ai_suggestion").map((c) => (
                  <option key={c} value={c}>{SOURCE_CLASS_LABELS[c]}</option>
                ))}
              </Select>
            </div>
            <Field name="license" label="Lizenz-/Nutzungshinweis" />
          </div>
        )}
        <p className="mt-2 text-xs text-muted">Nur rechtmäßig nutzbare Quellen erfassen. Keine erfundenen Quellen, Rückrufe oder Kosten.</p>
      </fieldset>
      <State state={state} />
      <Button disabled={pending}>{entry ? "Speichern" : "Eintrag anlegen"}</Button>
    </form>
  );
}
