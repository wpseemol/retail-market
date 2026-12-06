"use client";

import { useI18n } from "@/components/providers/LocaleProvider";
import { format } from "@/i18n/config";
import { formatLastSeen } from "@/lib/chat";

/** Green dot + "Online" or grey dot + "Offline" (with last seen when we know it). */
export default function StorePresenceBadge({
  online,
  lastSeenAt,
  className = "",
  showLastSeen = false,
}: {
  online: boolean | null;
  lastSeenAt?: string | null;
  className?: string;
  showLastSeen?: boolean;
}) {
  const { t, locale } = useI18n();
  const copy = t.storeChat;
  if (online === null) return null;
  const seen = !online && showLastSeen ? formatLastSeen(lastSeenAt, locale) : null;

  return (
    <span
      role="status"
      aria-label={`${copy.statusLabel}: ${online ? copy.online : copy.offline}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        online
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-border-default bg-bg-subtle text-text-secondary"
      } ${className}`}
    >
      <span className="relative flex size-2">
        {online ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/60" /> : null}
        <span className={`relative inline-flex size-2 rounded-full ${online ? "bg-emerald-500" : "bg-text-secondary/50"}`} />
      </span>
      {online ? copy.online : copy.offline}
      {seen ? <span className="font-normal opacity-80">· {format(copy.lastSeen, { time: seen })}</span> : null}
    </span>
  );
}
