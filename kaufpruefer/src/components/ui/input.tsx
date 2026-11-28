import * as React from "react";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-xl border border-border-strong bg-surface text-[15px] text-foreground outline-none transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-subtle hover:border-subtle/50 focus:border-accent/80 focus:ring-[3px] focus:ring-accent/15 aria-[invalid=true]:border-bad aria-[invalid=true]:ring-bad/15 disabled:opacity-55";

export function Input({ className, ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(field, "h-11 px-3.5", className)} {...p} />;
}

export function Textarea({ className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(field, "min-h-24 px-3.5 py-2.5", className)} {...p} />;
}

export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-[13px] font-medium text-muted", className)} {...p} />;
}

export function Select({ className, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(field, "h-11 px-3", className)} {...p} />;
}
