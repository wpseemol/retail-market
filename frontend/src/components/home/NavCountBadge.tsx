"use client";

import { cn } from "@/lib/utils";

type Props = {
  count: number;
  /** Extra classes for position tweaks (e.g. mobile tab bar). */
  className?: string;
  /** Hide from SR when parent already announces the count. */
  ariaHidden?: boolean;
  "aria-label"?: string;
};

/**
 * Compact count pip for header / mobile nav icons (cart, wishlist).
 * Caps at 99+; pops briefly when the count changes.
 */
export default function NavCountBadge({
  count,
  className,
  ariaHidden,
  "aria-label": ariaLabel,
}: Props) {
  if (count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);

  return (
    <span
      key={label}
      aria-hidden={ariaHidden || undefined}
      aria-label={ariaHidden ? undefined : ariaLabel}
      className={cn(
        // Sit centered on the icon’s top-right corner (parent must be `relative`).
        "nav-count-badge pointer-events-none absolute top-0 right-0 z-10 inline-flex h-[18px] min-w-[18px] -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full bg-brand-primary px-1 text-[10px] font-bold leading-none tracking-tight text-white tabular-nums shadow-[0_1px_4px_rgba(0,178,7,0.4)] ring-2 ring-bg-surface",
        className,
      )}
    >
      {/* Geist digits sit about 1px above the middle of the circle; nudge them down to look centred. */}
      <span className="relative top-px">{label}</span>
    </span>
  );
}
