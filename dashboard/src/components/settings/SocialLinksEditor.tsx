import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import {
  SOCIAL_NETWORKS,
  socialLinksFormSchema,
  type SocialKey,
  type SocialLinksFormValues,
} from "@/lib/validators/socialLinks";
import type { SiteSettingsApiResponse } from "@/lib/validators/siteSettings";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Settings = SiteSettingsApiResponse["settings"];

const KEYS = SOCIAL_NETWORKS.map((n) => n.key) as SocialKey[];
const byKey = (key: SocialKey) => SOCIAL_NETWORKS.find((n) => n.key === key)!;

function normalizeOrder(order: readonly string[] | undefined): SocialKey[] {
  const seen = new Set<SocialKey>();
  for (const key of [...(order ?? []), ...KEYS]) {
    if (KEYS.includes(key as SocialKey)) seen.add(key as SocialKey);
  }
  return [...seen];
}

function valuesFrom(settings: Settings): SocialLinksFormValues {
  return {
    facebook: settings.social_facebook ?? "",
    twitter: settings.social_twitter ?? "",
    youtube: settings.social_youtube ?? "",
    linkedin: settings.social_linkedin ?? "",
    instagram: settings.social_instagram ?? "",
  };
}

function savedKeys(settings: Settings): SocialKey[] {
  const values = valuesFrom(settings);
  return KEYS.filter((key) => values[key].trim() !== "");
}

type Props = {
  token: string;
  settings: Settings;
  onUpdated: (settings: Settings) => void;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

/**
 * Footer / top-bar social icons for the super admin: add a link, edit its URL, remove it, and
 * drag to reorder. A network without a URL is not shown on the storefront.
 * Reorder and remove save instantly; URL changes are saved with "Save links".
 */
export function SocialLinksEditor({ token, settings, onUpdated, onError, onSuccess }: Props) {
  const confirm = useConfirm();
  const [order, setOrder] = useState<SocialKey[]>(() => normalizeOrder(settings.social_order));
  const [listed, setListed] = useState<SocialKey[]>(() => savedKeys(settings));
  const [dragKey, setDragKey] = useState<SocialKey | null>(null);
  const [busy, setBusy] = useState(false);

  const form = useForm<SocialLinksFormValues>({
    resolver: zodResolver(socialLinksFormSchema),
    defaultValues: valuesFrom(settings),
  });

  useEffect(() => {
    setOrder(normalizeOrder(settings.social_order));
    form.reset(valuesFrom(settings), { keepDirtyValues: true });
    // Keep rows the admin just added but has not saved yet.
    setListed((prev) => {
      const next = new Set<SocialKey>(savedKeys(settings));
      for (const key of prev) next.add(key);
      return KEYS.filter((key) => next.has(key));
    });
  }, [settings, form]);

  const patch = useCallback(
    async (body: Record<string, unknown>) => {
      const data = await apiFetch<SiteSettingsApiResponse>("/api/dashboard/site-settings/chrome", {
        method: "PATCH",
        token,
        body,
      });
      onUpdated(data.settings);
      return data.settings;
    },
    [onUpdated, token],
  );

  const visible = order.filter((key) => listed.includes(key));
  const available = KEYS.filter((key) => !listed.includes(key));

  async function reorder(nextVisible: SocialKey[]) {
    const slots = order.map((key, i) => (listed.includes(key) ? i : -1)).filter((i) => i >= 0);
    const next = [...order];
    slots.forEach((slot, i) => {
      next[slot] = nextVisible[i];
    });
    const previous = order;
    setOrder(next);
    setBusy(true);
    try {
      await patch({ social_order: next });
      onSuccess("Social icon order saved");
    } catch (err) {
      setOrder(previous);
      onError(err instanceof ApiError ? err.message : "Could not save the social icon order");
    } finally {
      setBusy(false);
    }
  }

  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= visible.length) return;
    const next = [...visible];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void reorder(next);
  }

  function onDrop(target: SocialKey) {
    const from = dragKey ? visible.indexOf(dragKey) : -1;
    setDragKey(null);
    move(from, visible.indexOf(target));
  }

  function add(key: SocialKey) {
    setListed((prev) => KEYS.filter((k) => k === key || prev.includes(k)));
    window.setTimeout(() => form.setFocus(key), 0);
  }

  async function remove(key: SocialKey) {
    const network = byKey(key);
    const hasSaved = Boolean(valuesFrom(settings)[key].trim());
    if (hasSaved) {
      const ok = await confirm({
        title: `Remove ${network.label}?`,
        description: `The ${network.label} icon and its link are removed from the storefront top bar and footer. You can add it again later, but the link must be re-entered.`,
        confirmLabel: "Remove link",
      });
      if (!ok) return;
    }
    setListed((prev) => prev.filter((k) => k !== key));
    form.setValue(key, "", { shouldDirty: false });
    form.clearErrors(key);
    if (!hasSaved) return;
    setBusy(true);
    try {
      await patch({ [network.field]: null });
      onSuccess(`${network.label} removed`);
    } catch (err) {
      setListed((prev) => KEYS.filter((k) => k === key || prev.includes(k)));
      form.setValue(key, valuesFrom(settings)[key]);
      onError(err instanceof ApiError ? err.message : `Could not remove ${network.label}`);
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(values: SocialLinksFormValues) {
    // A row that is listed must have a link, otherwise it would silently disappear.
    let missing = false;
    for (const key of listed) {
      if (!values[key].trim()) {
        form.setError(key, { message: "Enter a link, or remove this icon" });
        missing = true;
      }
    }
    if (missing) return;
    setBusy(true);
    try {
      const body: Record<string, string | null> = {};
      for (const network of SOCIAL_NETWORKS) {
        body[network.field] = listed.includes(network.key) ? values[network.key].trim() : null;
      }
      const next = await patch(body);
      form.reset(valuesFrom(next));
      onSuccess("Social links saved");
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Could not save the social links");
    } finally {
      setBusy(false);
    }
  }

  const { isDirty } = form.formState;

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h3 className="text-sm font-semibold">Social links</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Icons shown in the storefront top bar and footer. Drag to reorder (saved instantly), add a link,
          or remove one. An icon with no link is never shown.
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit((v) => void onSubmit(v))} className="space-y-3" noValidate>
          {visible.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No social icons are shown on the storefront. Add a link below.
            </p>
          ) : (
            <ul className="space-y-2">
              {visible.map((key, index) => {
                const network = byKey(key);
                return (
                  <li
                    key={key}
                    draggable={!busy}
                    onDragStart={() => setDragKey(key)}
                    onDragEnd={() => setDragKey(null)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDrop(key)}
                    className={cn(
                      "flex flex-col gap-2 rounded-lg border border-border bg-background p-3 sm:flex-row sm:items-start",
                      dragKey === key && "opacity-60",
                    )}
                  >
                    <div className="flex items-center gap-3 sm:w-44 sm:shrink-0 sm:pt-1">
                      <button
                        type="button"
                        className="inline-flex size-8 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
                        aria-label={`Drag ${network.label} to reorder`}
                      >
                        <GripVertical className="size-4" />
                      </button>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
                        <img src={`/social/${key}.svg`} alt="" className="size-4 brightness-0 dark:invert" />
                      </span>
                      <span className="text-sm font-medium">{network.label}</span>
                    </div>
                    <FormField
                      control={form.control}
                      name={key}
                      render={({ field }) => (
                        <FormItem className="min-w-0 flex-1">
                          <FormControl>
                            <Input
                              {...field}
                              type="url"
                              inputMode="url"
                              autoComplete="off"
                              placeholder={network.placeholder}
                              aria-label={`${network.label} link`}
                              disabled={busy}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex items-center gap-1 sm:pt-0.5">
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
                        disabled={busy || index === visible.length - 1}
                        onClick={() => move(index, index + 1)}
                        aria-label={`Move ${network.label} down`}
                      >
                        <ArrowDown className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void remove(key)}
                        aria-label={`Remove ${network.label}`}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {available.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Add a social link:</span>
              {available.map((key) => (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => add(key)}
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" />
                  {byKey(key).label}
                </Button>
              ))}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-3">
            {isDirty ? <span className="text-xs text-muted-foreground">Unsaved link changes</span> : null}
            <Button type="submit" size="sm" disabled={busy || !isDirty}>
              {busy ? "Saving…" : "Save links"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
