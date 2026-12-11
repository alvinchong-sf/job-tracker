import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge class names; later Tailwind classes win over conflicting earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function daysSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}

export function formatSalary(min: number | null, max: number | null, currency: string | null) {
  if (min == null && max == null) return null;
  const f = new Intl.NumberFormat("en-US", {
    style: "currency", currency: currency ?? "USD", notation: "compact", maximumFractionDigits: 1,
  });
  if (min != null && max != null) return `${f.format(min)} – ${f.format(max)}`;
  return f.format((min ?? max)!);
}
