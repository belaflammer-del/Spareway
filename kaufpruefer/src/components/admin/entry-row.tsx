import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { reviewEntryAction } from "@/lib/admin/knowledge-actions";
import { ENTRY_STATUS_LABELS, ENTRY_TYPE_LABELS, SOURCE_CLASS_LABELS, type KnEntry, type KnProduct } from "@/lib/knowledge/model";

const STATUS_TONE = { pending_review: "warn", approved: "good", rejected: "bad", outdated: "neutral" } as const;

export function EntryRow({ e, product, back }: { e: KnEntry; product?: KnProduct; back: string }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <Link href={`/admin/wissen/eintrag/${e.id}`} className="hover:underline">{e.title}</Link>
          <Badge tone={STATUS_TONE[e.status]}>{ENTRY_STATUS_LABELS[e.status]}</Badge>
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {ENTRY_TYPE_LABELS[e.entryType]} · {SOURCE_CLASS_LABELS[e.sourceClass]} · v{e.version}
          {product ? ` · ${product.displayName}` : ""}
          {e.variantIds.length ? ` · ${e.variantIds.length} Variante(n)` : ""}
          {e.sourceId ? "" : " · ohne Quelle"}
        </p>
      </div>
      {e.status === "pending_review" && (
        <div className="flex shrink-0 gap-2">
          <form action={reviewEntryAction}>
            <input type="hidden" name="id" value={e.id} />
            <input type="hidden" name="decision" value="approved" />
            <input type="hidden" name="back" value={back} />
            <Button size="sm" disabled={!e.sourceId || e.sourceClass === "ai_suggestion" || e.sourceClass === "community_unverified"} title={!e.sourceId ? "Erst Quelle hinterlegen" : undefined}>Freigeben</Button>
          </form>
          <form action={reviewEntryAction}>
            <input type="hidden" name="id" value={e.id} />
            <input type="hidden" name="decision" value="rejected" />
            <input type="hidden" name="back" value={back} />
            <Button size="sm" variant="outline">Ablehnen</Button>
          </form>
        </div>
      )}
    </li>
  );
}

