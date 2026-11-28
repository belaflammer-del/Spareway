"use client";

import dynamic from "next/dynamic";
import type { LucideIcon } from "lucide-react";
import type { ModelName } from "@/components/home/three-models";
import { cn } from "@/lib/utils";

const ModelViewer = dynamic(() => import("@/components/report/model-viewer").then((m) => m.ModelViewer), { ssr: false });

/** Leerer Zustand: kleines Motiv, kurze Erklärung, eine sinnvolle nächste Aktion. */
export function EmptyState({ model, icon: Icon, title, text, children, className }: { model?: ModelName; icon?: LucideIcon; title: string; text?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center rounded-2xl bg-surface-2/50 px-6 py-7 text-center", className)}>
      {model ? (
        <ModelViewer model={model} label={false} className="h-24 w-40" />
      ) : Icon ? (
        <span className="mb-3 flex size-11 items-center justify-center rounded-full border border-border-strong bg-surface text-muted"><Icon className="size-5" /></span>
      ) : null}
      <p className="font-medium">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}
      {children}
    </div>
  );
}
