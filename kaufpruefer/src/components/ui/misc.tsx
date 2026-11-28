import * as React from "react";
import { cn } from "@/lib/utils";

export function Separator({ className }: { className?: string }) {
  return <div role="separator" className={cn("h-px w-full bg-border", className)} />;
}

export function Progress({ value, className, tone = "accent" }: { value: number; className?: string; tone?: "accent" | "good" | "warn" | "bad" }) {
  const color = { accent: "bg-accent", good: "bg-good", warn: "bg-warn", bad: "bg-bad" }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-[width] duration-700 ease-[var(--ease-out)]", color)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn("inline-block size-4 animate-spin rounded-full border-[1.5px] border-current border-t-transparent opacity-80", className)} aria-hidden />;
}

export function SectionTitle({ eyebrow, title, desc, className }: { eyebrow?: string; title: string; desc?: string; className?: string }) {
  return (
    <div className={cn("max-w-2xl", className)}>
      {eyebrow && <p className="t-label mb-2 !text-accent">{eyebrow}</p>}
      <h2 className="t-page">{title}</h2>
      {desc && <p className="mt-2 text-muted text-pretty">{desc}</p>}
    </div>
  );
}

export function Alert({ tone = "info", title, children, className }: { tone?: "info" | "warn" | "bad" | "good" | "demo"; title?: string; children?: React.ReactNode; className?: string }) {
  const map = {
    info: "border-info/25 bg-info-soft [--dot:var(--info)]",
    warn: "border-warn/30 bg-warn-soft [--dot:var(--warn)]",
    bad: "border-bad/30 bg-bad-soft [--dot:var(--bad)]",
    good: "border-good/25 bg-good-soft [--dot:var(--good)]",
    demo: "border-demo/25 bg-demo-soft [--dot:var(--demo)]",
  };
  return (
    <div className={cn("relative rounded-xl border py-3 pl-9 pr-4 text-sm", map[tone], className)} role={tone === "bad" ? "alert" : "status"}>
      <span aria-hidden className="absolute left-4 top-[1.15rem] size-1.5 rounded-full bg-[var(--dot)]" />
      {title && <p className="font-semibold text-foreground">{title}</p>}
      {children && <div className={cn(title && "mt-0.5", "text-foreground/80")}>{children}</div>}
    </div>
  );
}
