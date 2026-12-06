export const INPUT_CLASS =
  "h-11 w-full rounded-lg border border-border-default bg-bg-base px-3.5 text-sm text-text-primary outline-none transition-colors placeholder:text-text-secondary/70 focus:border-brand-primary aria-invalid:border-error";
export const TEXTAREA_CLASS =
  "w-full resize-none rounded-lg border border-border-default bg-bg-base px-3.5 py-2.5 text-sm text-text-primary outline-none transition-colors placeholder:text-text-secondary/70 focus:border-brand-primary aria-invalid:border-error";
export const PRIMARY_BUTTON =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60";
export const SECONDARY_BUTTON =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border-default px-4 text-sm font-medium text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary disabled:cursor-not-allowed disabled:opacity-60";

export const STATUS_STYLES: Record<string, string> = {
  open: "bg-info/10 text-info",
  in_progress: "bg-warning/10 text-warning",
  waiting_requester: "bg-brand-primary/10 text-brand-primary",
  resolved: "bg-brand-primary/10 text-brand-primary",
  closed: "bg-bg-subtle text-text-secondary",
};
