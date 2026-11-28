"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import type { ImportPreview } from "@/lib/knowledge/import";

const ACTION: Record<string, { label: string; tone: "good" | "info" | "neutral" | "bad" | "warn" }> = {
  create: { label: "neu", tone: "good" },
  update: { label: "ergänzt", tone: "info" },
  duplicate: { label: "Duplikat", tone: "neutral" },
  invalid: { label: "ungültig", tone: "bad" },
  product_missing: { label: "Produkt fehlt", tone: "warn" },
  variant_missing: { label: "Variante fehlt", tone: "warn" },
};

export function KnowledgeImport() {
  const [kind, setKind] = useState<"products" | "entries">("products");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [approve, setApprove] = useState(false);
  const [busy, setBusy] = useState(false);

  async function call(commit: boolean) {
    if (!file) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/knowledge/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, filename: file.name, text: file.text, commit, approveWithSource: approve }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error?.message ?? "Fehler");
      if (commit) {
        toast.success(`Import: ${j.created} neu, ${j.updated} ergänzt`);
        setPreview(null);
        setFile(null);
      } else setPreview(j.preview);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const rows = preview ? (preview.kind === "products" ? preview.products : preview.entries) : [];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="kind">Art der Daten</Label>
          <Select id="kind" value={kind} onChange={(e) => { setKind(e.target.value as "products" | "entries"); setPreview(null); }}>
            <option value="products">Produkte & Varianten</option>
            <option value="entries">Wissenseinträge</option>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="file">Datei (CSV oder JSON, max. 5 MB)</Label>
          <input
            id="file"
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="text-sm"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setPreview(null);
              setFile(f ? { name: f.name, text: await f.text() } : null);
            }}
          />
        </div>
      </div>
      {kind === "entries" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={approve} onChange={(e) => setApprove(e.target.checked)} /> Einträge mit hinterlegter Quelle direkt freigeben (sonst Prüfwarteschlange)
        </label>
      )}
      <div className="flex gap-2">
        <Button variant="outline" disabled={!file || busy} onClick={() => call(false)}>Vorschau & Prüfung</Button>
        <Button disabled={!preview || busy || preview.summary.create + preview.summary.update === 0} onClick={() => call(true)}>Importieren</Button>
      </div>
      {preview && (
        <div className="space-y-2">
          <p className="text-sm">
            {preview.summary.total} Datensätze · <b>{preview.summary.create}</b> neu · {preview.summary.update} ergänzt · {preview.summary.duplicate} Duplikate · {preview.summary.invalid} nicht importierbar
          </p>
          <div className="max-h-96 overflow-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2">
                <tr><th className="p-2">Zeile</th><th className="p-2">Datensatz</th><th className="p-2">Ergebnis</th><th className="p-2">Hinweis</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const d = r.data as { brand?: string; family?: string; generation?: string; title?: string } | undefined;
                  return (
                    <tr key={r.row} className="border-t border-border align-top">
                      <td className="p-2 tabular">{r.row}</td>
                      <td className="p-2">{d ? [d.brand, d.family, d.generation, d.title && `– ${d.title}`].filter(Boolean).join(" ") : "–"}</td>
                      <td className="p-2"><Badge tone={ACTION[r.action].tone}>{ACTION[r.action].label}</Badge></td>
                      <td className="p-2 text-muted">{[...r.errors, r.note].filter(Boolean).join(" · ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">Spalten & Beispiel</summary>
        <p className="mt-2">Produkte (CSV, eine Zeile je Variante): category; brand; family; generation; bodyStyle; displayName; aliases; productionFrom; productionTo; modelNumbers; region; variantName; variantCode; variantAliases; variantFrom; variantTo</p>
        <p className="mt-1">Wissenseinträge: category; brand; family; generation; variants; yearFrom; yearTo; entryType ({"weakness, defect, maintenance, repair_cost, part_cost, recommendation, inspection_check, fraud_risk, counterfeit_hint, recall, spec_note"}); title; detail; severity; checkAdvice; costMinEur; costMaxEur; costNote; sourceTitle; sourceUrl; sourcePublisher; sourceClass; publishedAt; license; confidence</p>
        <p className="mt-1">JSON: {"{ \"products\": [...] }"} bzw. {"{ \"entries\": [...] }"} mit denselben Feldern (Varianten als Array „variants“).</p>
      </details>
    </div>
  );
}
