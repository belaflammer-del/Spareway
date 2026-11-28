import { LogoMark } from "@/components/layout/logo";
import { cn } from "@/lib/utils";

/** Token-Guthaben als digitale Wallet-Karte (feine Linien, große Zahl). */
export function WalletCard({ balance, perCheck, children, className }: { balance: number; perCheck: number; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-3xl border border-border-strong bg-[linear-gradient(145deg,var(--surface-2),var(--surface)_60%)] p-5 sm:p-6", className)}>
      <svg aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 text-foreground/[0.06]" viewBox="0 0 200 200" fill="none" stroke="currentColor">
        {[30, 48, 66, 84, 98].map((r) => <circle key={r} cx="100" cy="100" r={r} strokeWidth="0.6" />)}
      </svg>
      <div aria-hidden className="pointer-events-none absolute inset-x-6 bottom-0 h-px bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--accent)_60%,transparent),transparent)]" />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="t-label">Token-Guthaben</p>
          <p className="tabular mt-2 text-[52px] font-semibold leading-none tracking-[-0.045em]">{balance}</p>
          <p className="mt-2 text-[13px] text-muted">{perCheck === 1 ? "1 Token = 1 vollständiger Kaufcheck" : `${perCheck} Tokens je Kaufcheck`}</p>
        </div>
        <LogoMark className="size-8" />
      </div>
      {children && <div className="relative mt-5">{children}</div>}
    </div>
  );
}
