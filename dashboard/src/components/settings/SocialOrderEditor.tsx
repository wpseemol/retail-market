import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import type { SiteSettingsApiResponse } from "@/lib/validators/siteSettings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NETWORKS = [
  { key: "facebook", label: "Facebook", field: "social_facebook" },
  { key: "twitter", label: "X / Twitter", field: "social_twitter" },
  { key: "youtube", label: "YouTube", field: "social_youtube" },
  { key: "linkedin", label: "LinkedIn", field: "social_linkedin" },
  { key: "instagram", label: "Instagram", field: "social_instagram" },
] as const;

type Settings = SiteSettingsApiResponse["settings"];
type Key = (typeof NETWORKS)[number]["key"];

function normalize(order: readonly string[] | undefined): Key[] {
  const known = NETWORKS.map((n) => n.key) as Key[];
  const seen = new Set<Key>();
  for (const key of [...(order ?? []), ...known]) {
    if (known.includes(key as Key)) seen.add(key as Key);
  }
  return [...seen];
}

type Props = {
  token: string;
  settings: Settings;
  onUpdated: (settings: Settings) => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

/**
 * Drag & drop order of the social icons in the storefront top bar and footer.
 * Saves instantly; networks without a URL stay hidden on the storefront (set URLs in Header settings).
 */
export function SocialOrderEditor({ token, settings, onUpdated, onError, onSuccess }: Props) {
  const [order, setOrder] = useState<Key[]>(() => normalize(settings.social_order));
  const [dragKey, setDragKey] = useState<Key | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setOrder(normalize(settings.social_order));
  }, [settings.social_order]);

  async function persist(next: Key[], previous: Key[]) {
    setOrder(next);
    setBusy(true);
    try {
      const data = await apiFetch<SiteSettingsApiResponse>("/api/dashboard/site-settings/chrome", {
        method: "PATCH",
        token,
        body: { social_order: next },
      });
      onUpdated(data.settings);
      onSuccess("Social icon order saved");
    } catch (err) {
      setOrder(previous);
      onError(err instanceof ApiError ? err.message : "Could not save the social icon order");
    } finally {
      setBusy(false);
    }
  }

  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= order.length) return;
    const next = [...order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void persist(next, order);
  }

  function onDrop(targetKey: Key) {
    const from = dragKey ? order.indexOf(dragKey) : -1;
    setDragKey(null);
    move(from, order.indexOf(targetKey));
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div>
        <h3 className="text-sm font-semibold">Social icons order</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Drag to reorder the social icons shown in the storefront top bar and footer. Networks without a URL
          are hidden — add URLs in Header settings.
        </p>
      </div>
      <ul className="space-y-2">
        {order.map((key, index) => {
          const network = NETWORKS.find((n) => n.key === key)!;
          const url = settings[network.field];
          return (
            <li
              key={key}
              draggable={!busy}
              onDragStart={() => setDragKey(key)}
              onDragEnd={() => setDragKey(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(key)}
              className={cn(
                "flex items-center gap-3 rounded-lg border border-border bg-background p-3",
                dragKey === key && "opacity-60",
              )}
            >
              <button
                type="button"
                className="inline-flex size-8 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
                aria-label={`Drag ${network.label} to reorder`}
              >
                <GripVertical className="size-4" />
              </button>
              <span className="w-5 text-xs text-muted-foreground">{index + 1}</span>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
                <img src={`/social/${key}.svg`} alt="" className="size-4 brightness-0 dark:invert" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{network.label}</p>
                <p className={cn("truncate text-[11px]", url ? "text-muted-foreground" : "text-amber-600")}>
                  {url || "No URL — hidden on the storefront"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={busy || index === 0}
                  onClick={() => move(index, index - 1)}
                  aria-label={`Move ${network.label} up`}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={busy || index === order.length - 1}
                  onClick={() => move(index, index + 1)}
                  aria-label={`Move ${network.label} down`}
                >
                  <ArrowDown className="size-4" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
