import { forwardRef, type ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type NativeSelectProps = ComponentProps<"select"> & {
  /** Classes for the wrapper (margins, width). */
  wrapperClassName?: string;
};

/**
 * Native `<select>` with the browser arrow hidden and our own chevron inset from the edge.
 * The default arrow hugs the border and ignores padding, which looks broken on dark cards.
 */
export const NativeSelect = forwardRef<HTMLSelectElement, NativeSelectProps>(
  function NativeSelect({ className, wrapperClassName, children, ...props }, ref) {
    return (
      <div className={cn("relative w-full", wrapperClassName)}>
        <select
          ref={ref}
          {...props}
          className={cn(
            "w-full cursor-pointer appearance-none pr-10 disabled:cursor-not-allowed",
            className,
          )}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-text-secondary"
        />
      </div>
    );
  },
);
