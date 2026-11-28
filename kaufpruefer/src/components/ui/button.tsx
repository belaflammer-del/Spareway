import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/** Einheitliche Buttons: ruhig, präzise, kurze Druck-Rückmeldung. */
export const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-[background-color,border-color,color,transform,opacity] duration-150 ease-[var(--ease-out)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-fg font-semibold hover:bg-accent-hover",
        dark: "bg-foreground text-background hover:opacity-90",
        accent: "bg-accent text-accent-fg font-semibold hover:bg-accent-hover",
        outline: "border border-border-strong bg-surface text-foreground hover:bg-surface-2",
        ghost: "text-foreground hover:bg-surface-2",
        subtle: "bg-surface-2 text-foreground hover:bg-surface-3",
        danger: "bg-bad text-white hover:opacity-90",
        link: "h-auto px-0 text-accent underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        sm: "h-9 rounded-[10px] px-3 text-[13px]",
        md: "h-11 px-4.5 text-[15px]",
        lg: "h-12 px-6 text-[15px]",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Ladezustand: Spinner, nicht klickbar, Breite bleibt stabil */
  loading?: boolean;
}

export function Button({ className, variant, size, asChild, loading, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  if (asChild) return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props}>{children}</Comp>;
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <Loader2 className="absolute animate-spin" aria-hidden />}
      <span className={cn("inline-flex items-center gap-2", loading && "invisible")}>{children}</span>
    </Comp>
  );
}

/** Rundes Icon-Button mit Pflicht-Beschriftung für Screenreader. */
export function IconButton({ label, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("inline-flex size-10 items-center justify-center rounded-full text-muted transition duration-150 hover:bg-surface-2 hover:text-foreground active:scale-95 [&_svg]:size-[18px]", className)}
      {...p}
    />
  );
}
