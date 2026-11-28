import type { Metadata } from "next";
import { FinderView } from "@/components/finder/finder-view";
import { ModeSwitch } from "@/components/finder/mode-switch";
import { Alert } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/session";
import { featureOn } from "@/lib/config/features";
import { getPricing } from "@/lib/wallet/service";

export const metadata: Metadata = { title: "Deal Finder" };

export default async function FinderPage({ searchParams }: PageProps<"/finder">) {
  await requireUser("/finder");
  const sp = await searchParams;
  const [on, pricing] = await Promise.all([featureOn("finder"), getPricing()]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <ModeSwitch active="finder" />
      <h1 className="text-3xl font-semibold tracking-tight">Finde deinen nächsten guten Deal.</h1>
      <p className="mt-2 text-muted">Beschreib, was du suchst – wir übersetzen es in Filter, durchsuchen die verfügbaren Quellen und bewerten die Treffer vor.</p>
      {on ? (
        <FinderView fullCheckCost={pricing.fullCheckCost} initialSearchId={typeof sp.suche === "string" ? sp.suche : undefined} />
      ) : (
        <Alert tone="info" className="mt-6">Der Deal Finder ist derzeit deaktiviert.</Alert>
      )}
    </div>
  );
}
