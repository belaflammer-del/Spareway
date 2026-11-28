"use client";

import dynamic from "next/dynamic";
import type { ModelName } from "@/components/home/three-models";

const ModelViewer = dynamic(() => import("@/components/report/model-viewer").then((m) => m.ModelViewer), { ssr: false });

export function EmptyModel({ model }: { model: ModelName }) {
  return <ModelViewer model={model} label={false} className="h-24 w-40" />;
}
