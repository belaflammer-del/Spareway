import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import Link from "next/link";
import { AccountList } from "@/components/dashboard/account-nav";
import { accountNavItems } from "@/lib/account-nav";
import { signOutAction } from "@/lib/auth/actions";
import { AnalysisList } from "@/components/dashboard/analysis-list";
import { NotificationsPanel } from "@/components/dashboard/notifications";
import { SavingsCard } from "@/components/dashboard/savings-card";
import { WalletCard } from "@/components/dashboard/wallet-card";
import { getPricing } from "@/lib/wallet/service";
import { savingsSummary } from "@/lib/akte/outcome";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const sp = await searchParams;
  const store = getStore();
  const [balance, analyses, allAnalyses, notifications, watches, savings, savedOffers, activeSearches, pricing] = await Promise.all([
    store.getBalance(user.id),
    store.listAnalyses(user.id, 5),
    store.listAnalyses(user.id, 500),
    store.listNotifications(user.id, 20),
    store.listWatches(user.id),
    savingsSummary(user.id),
    store.tCount("finder_marks", { eq: { userId: user.id, mark: "saved" } }),
    store.tCount("finder_searches", { eq: { userId: user.id, active: true } }),
    getPricing(),
  ]);
  const watched = (await Promise.all(watches.map(async (w) => ({ w, a: await store.getAnalysis(w.analysisId, user.id) })))).filter((x) => x.a);
  const name = user.email.split("@")[0].split(/[._-]/)[0];
  const hour = new Date().toLocaleString("de-DE", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" });
  const greet = Number(hour) < 11 ? "Guten Morgen" : Number(hour) < 18 ? "Hallo" : "Guten Abend";
  const stats = [
    { label: "Geprüfte Angebote", value: allAnalyses.filter((a) => a.status === "completed").length, href: "/dashboard/analyses" },
    { label: "Gemerkte Angebote", value: savedOffers, href: "/finder" },
    { label: "Aktive Suchaufträge", value: activeSearches, href: "/finder" },
    { label: "Beobachtete Angebote", value: watched.length, href: "#beobachtet" },
  ];
  return (
    <div className="space-y-6">
      <div>
        <p className="t-label">Übersicht</p>
        <h1 className="t-page mt-1">{greet}{name && name.length <= 20 ? `, ${name.charAt(0).toUpperCase()}${name.slice(1)}` : ""}</h1>
      </div>
      {sp.verified && <Alert tone="good">Deine E-Mail-Adresse wurde bestätigt.</Alert>}
      {sp.pw === "updated" && <Alert tone="good">Dein Passwort wurde geändert.</Alert>}
      {!user.emailVerified && <Alert tone="warn">Bitte bestätige deine E-Mail-Adresse über den Link in der Bestätigungs-E-Mail.</Alert>}
      <div className="grid gap-3 lg:grid-cols-2">
        <WalletCard balance={balance} perCheck={pricing.fullCheckCost}>
          <div className="flex gap-2">
            <Button asChild size="sm"><Link href="/check">Angebot prüfen</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/dashboard/wallet">Tokens kaufen</Link></Button>
          </div>
        </WalletCard>
        <SavingsCard s={savings} />
      </div>
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className="bg-surface">
            <Link href={s.href} className="block px-4 py-3.5 transition-colors hover:bg-surface-2">
              <p className="tabular text-[24px] font-semibold leading-none tracking-tight">{s.value}</p>
              <p className="mt-1.5 text-[12px] text-muted">{s.label}</p>
            </Link>
          </li>
        ))}
      </ul>
      <div id="benachrichtigungen" className="scroll-mt-20">
        <NotificationsPanel items={notifications} />
      </div>
      {watched.length > 0 && (
        <div id="beobachtet" className="scroll-mt-20">
          <h2 className="t-section mb-3">Beobachtete Angebote</h2>
          <ul className="space-y-2">
            {watched.map(({ w, a }) => (
              <li key={w.id}>
                <Link href={`/analysis/${w.analysisId}#s-watch`} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 text-sm">
                  <span className="min-w-0 truncate font-medium">{a!.title}</span>
                  <span className="shrink-0 text-xs text-muted">{w.mode === "auto" ? "automatisch" : "manuell"}{w.lastCheckedAt ? ` · ${new Date(w.lastCheckedAt).toLocaleDateString("de-DE")}` : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="t-section">Letzte Kaufberichte</h2>
          <Link href="/dashboard/analyses" className="text-sm text-muted hover:text-foreground">Alle ansehen</Link>
        </div>
        <AnalysisList items={analyses} />
      </div>
      <AccountList items={accountNavItems(user.isAdmin)}>
        <li>
          <form action={signOutAction}>
            <button className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px] text-bad transition-colors hover:bg-bad-soft">
              <LogOut className="size-[18px]" /> Abmelden
            </button>
          </form>
        </li>
      </AccountList>
    </div>
  );
}
