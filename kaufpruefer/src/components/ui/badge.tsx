import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

/** Kompakte Status-Plakette: zarter Ton + feine Kontur, Text bleibt lesbar. */
export const badgeVariants = cva("inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-medium leading-4 [&_svg]:size-3", {
  variants: {
    tone: {
      neutral: "border-border-strong bg-surface-2 text-muted",
      good: "border-good/25 bg-good-soft text-good",
      warn: "border-warn/25 bg-warn-soft text-warn",
      risk: "border-risk/25 bg-risk-soft text-risk",
      bad: "border-bad/25 bg-bad-soft text-bad",
      info: "border-info/25 bg-info-soft text-info",
      accent: "border-accent/30 bg-accent-soft text-accent",
      demo: "border-demo/25 bg-demo-soft text-demo",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...p} />;
}
