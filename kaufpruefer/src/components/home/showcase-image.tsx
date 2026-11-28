import type { ShowcaseAsset } from "@/lib/showcase/assets";
import { cn } from "@/lib/utils";

/** Responsive Produktbild (AVIF → WebP), transparent. */
export function ShowcaseImage({ asset, sizes = "(min-width: 768px) 520px, 88vw", priority, className }: { asset: ShowcaseAsset; sizes?: string; priority?: boolean; className?: string }) {
  const set = (ext: string) => `${asset.src}-720.${ext} 720w, ${asset.src}-1280.${ext} 1280w`;
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${asset.src}-720.webp`}
        alt={asset.alt}
        width={720}
        height={720}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        draggable={false}
        className={cn("h-full w-full select-none object-contain", className)}
      />
    </picture>
  );
}
