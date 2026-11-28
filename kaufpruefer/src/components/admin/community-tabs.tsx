import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { moderateCommunityAction } from "@/lib/admin/knowledge-actions";
import { feedbackSummary } from "@/lib/community/service";
import type { CommunityReport } from "@/lib/community/schemas";
import { CATEGORY_LABELS, formatEur } from "@/lib/domain/labels";
import type { Category } from "@/lib/domain/schemas";
import { getStore } from "@/lib/store";

const FLAG_LABELS: Record<string, string> = {
  price_far_below_asking: "Preis weit unter Angebot",
  price_far_above_asking: "Preis weit über Angebot",
  repair_cost_implausible: "Reparaturkosten unplausibel",
  contains_link: "enthält Link",
  spam_pattern: "Spam-Muster",
  personal_data_removed: "pers. Daten entfernt",
  high_velocity: "viele Berichte in kurzer Zeit",
};

/** Moderation freiwilliger Kaufberichte – ohne Nutzerkennung, nur Inhalt und Auffälligkeiten. */
export async function AdminCommunityTab() {
  const store = getStore();
  const [pending, counts] = await Promise.all([
    store.tList<CommunityReport>("community_reports", { in: { status: ["pending", "spam"] }, order: { field: "createdAt", asc: false }, limit: 100 }),
    Promise.all((["pending", "approved", "rejected", "spam"] as const).map(async (s) => [s, await store.tCount("community_reports", { eq: { status: s } })] as const)),
  ]);
  const act = (r: CommunityReport, status: string, label: string, variant: "primary" | "outline" | "ghost" = "outline") => (
    <form action={moderateCommunityAction}>
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="status" value={status} />
      <Button size="sm" variant={variant}>{label}</Button>
    </form>
  );
  return (
    <Card className="p-5">
      <h2 className="font-semibold">Community-Kaufberichte</h2>
      <p className="mt-1 text-xs text-muted">{counts.map(([s, n]) => `${{ pending: "offen", approved: "freigegeben", rejected: "abgelehnt", spam: "Spam" }[s]}: ${n}`).join(" · ")} · Freigegebene Berichte fließen nur aggregiert (ab Mindestanzahl) und nie automatisch in die Wissensdatenbank ein.</p>
      <ul className="mt-3 divide-y divide-border text-sm">
        {pending.map((r) => (
          <li key={r.id} className="space-y-1 py-3">
            <p className="flex flex-wrap items-center gap-2">
              <b>{CATEGORY_LABELS[r.category as Category] ?? r.category}</b>
              {r.bought ? `gekauft${r.paidEur ? ` für ${formatEur(r.paidEur)}` : ""}${r.askingEur ? ` (Angebot ${formatEur(r.askingEur)})` : ""}` : "nicht gekauft"}
              <Badge tone={r.trust === "low" ? "warn" : "neutral"}>Vertrauen {r.trust}</Badge>
              {r.status === "spam" && <Badge tone="bad">Spam-Verdacht</Badge>}
              {!r.shareCommunity && <Badge>nur intern</Badge>}
            </p>
            <p className="text-xs text-muted">
              Zustand {r.conditionRating ?? "–"}/5 · Beschreibung {r.matchedListing ?? "–"} · Einschätzung bestätigt {r.assessmentConfirmed ?? "–"} · Zufriedenheit {r.satisfaction ?? "–"}/5
              {r.defects.length ? ` · Mängel: ${r.defects.join(", ")}` : ""}
              {r.repairCostEur ? ` · Reparatur ${formatEur(r.repairCostEur)}` : ""}
            </p>
            {(r.defectsNote || r.repairsNeeded) && <p className="text-xs">„{[r.defectsNote, r.repairsNeeded].filter(Boolean).join(" · ")}“</p>}
            {r.flags.length > 0 && <p className="text-xs text-warn">Auffällig: {r.flags.map((f) => FLAG_LABELS[f] ?? f).join(", ")}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {act(r, "approved", "Freigeben", "primary")}
              {act(r, "rejected", "Ablehnen")}
              {act(r, "spam", "Spam", "ghost")}
            </div>
          </li>
        ))}
        {!pending.length && <li className="py-3 text-muted">Keine offenen Berichte.</li>}
      </ul>
    </Card>
  );
}

/** Auswertung des freiwilligen Feedbacks zur Analysequalität (kein Modelltraining). */
export async function AdminFeedbackTab() {
  const s = await feedbackSummary();
  const list = (xs: [string, number][]) => (xs.length ? <ul className="mt-1 space-y-0.5 text-xs">{xs.map(([t, n]) => <li key={t}>{n}× {t}</li>)}</ul> : <p className="mt-1 text-xs text-muted">–</p>);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <h2 className="font-semibold">Preisbewertung ({s.total} Rückmeldungen)</h2>
        <p className="mt-2 text-sm">Passte: {s.price.accurate} · zu hoch: {s.price.too_high} · zu niedrig: {s.price.too_low} · unsicher: {s.price.unsure}</p>
        <p className="mt-3 text-sm font-medium">Am häufigsten als unzutreffend markiert</p>
        {list(s.wrong)}
        <p className="mt-3 text-sm font-medium">Am häufigsten als hilfreich markiert</p>
        {list(s.helpful)}
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">Nicht erkannte Mängel (geschwärzt)</h2>
        <ul className="mt-2 space-y-1.5 text-xs">
          {s.missed.map((m) => <li key={m.at}>„{m.text}“ <span className="text-muted">· {m.at.slice(0, 10)}</span></li>)}
          {!s.missed.length && <li className="text-muted">Noch keine.</li>}
        </ul>
        <p className="mt-3 text-xs text-muted">Nutzung: gezielte Verbesserung von Prompts, Wissensdatenbank und Bewertungslogik. Kein automatisches Modelltraining mit Nutzerdaten.</p>
      </Card>
    </div>
  );
}
