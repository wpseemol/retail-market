import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { DatabaseBackup, Download, Loader2, Trash2 } from "lucide-react";
import { ApiError, apiDownload, apiFetch } from "@/lib/api";
import { saveBlob } from "@/components/products/productCsvDownload";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CHAT_RETENTION_CHOICES,
  chatRetentionFormSchema,
  type ChatRetentionFormValues,
} from "@/lib/validators/storeChat";

const ENDPOINT = "/api/dashboard/chat-data";

type ChatData = {
  retention_months: number | null;
  last_purge_at: string | null;
  last_purge_count: number;
  due_count: number;
  totals: { chats: number; messages: number };
};

const toChoice = (months: number | null): ChatRetentionFormValues["retention"] =>
  months === null ? "off" : (String(months) as ChatRetentionFormValues["retention"]);

/**
 * Super admin only: choose when old chats are deleted automatically, and download a backup of
 * every chat together with the shopper's email and phone (to review or train on behaviour).
 */
export function ChatDataDialog() {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<ChatData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"json" | "csv" | null>(null);
  const [purging, setPurging] = useState(false);

  const form = useForm<ChatRetentionFormValues>({
    resolver: zodResolver(chatRetentionFormSchema),
    defaultValues: { retention: "off" },
  });

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const next = await apiFetch<ChatData>(ENDPOINT, { method: "GET" });
      setData(next);
      form.reset({ retention: toChoice(next.retention_months) });
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Could not load chat settings");
    }
  }, [form]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function onSave(values: ChatRetentionFormValues) {
    const months = values.retention === "off" ? null : Number(values.retention);
    if (months !== null) {
      const ok = await confirm({
        title: `Delete chats after ${months} month${months === 1 ? "" : "s"}?`,
        description:
          "Every chat with no message for that long is deleted for good, for the shopper and the store, and the check runs automatically. Download a backup first if you may need them. This cannot be undone.",
        confirmLabel: "Turn on auto-delete",
        tone: "warning",
      });
      if (!ok) return;
    }
    try {
      const next = await apiFetch<ChatData & { message: string }>(ENDPOINT, {
        method: "PATCH",
        body: { retention_months: months },
      });
      setData(next);
      form.reset({ retention: toChoice(next.retention_months) });
      toast.success(next.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save");
    }
  }

  async function purgeNow() {
    if (!data?.retention_months) return;
    const ok = await confirm({
      title: `Delete ${data.due_count} old chat${data.due_count === 1 ? "" : "s"} now?`,
      description: `Chats with no message for ${data.retention_months} month(s) are removed immediately, with all their messages. This cannot be undone.`,
      confirmLabel: "Delete now",
    });
    if (!ok) return;
    setPurging(true);
    try {
      const next = await apiFetch<ChatData & { message: string }>(`${ENDPOINT}/purge`, { method: "POST", body: {} });
      setData(next);
      toast.success(next.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not delete");
    } finally {
      setPurging(false);
    }
  }

  async function exportChats(format: "json" | "csv") {
    const ok = await confirm({
      title: "Download all chats?",
      description:
        "The file includes every conversation with each shopper's name, email and phone number. Keep it private, store it safely, and use it only for reviewing or training on customer behaviour.",
      confirmLabel: "Download backup",
      tone: "warning",
    });
    if (!ok) return;
    setExporting(format);
    try {
      const { blob, filename } = await apiDownload(`${ENDPOINT}/export?format=${format}`);
      saveBlob(blob, filename ?? `niyenin-chats.${format}`);
      toast.success("Chat backup downloaded");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Download failed");
    } finally {
      setExporting(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <DatabaseBackup className="size-4" /> Retention &amp; backup
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Chat data</DialogTitle>
          <DialogDescription>
            Choose how long chats are kept, and back them up with the shopper's email and phone when you need them.
          </DialogDescription>
        </DialogHeader>

        {loadError ? (
          <p className="text-sm text-destructive" role="alert">
            {loadError}
          </p>
        ) : !data ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <Form {...form}>
              <form onSubmit={(event) => void form.handleSubmit(onSave)(event)} className="flex flex-col gap-3" noValidate>
                <FormField
                  control={form.control}
                  name="retention"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Delete chats automatically after</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CHAT_RETENTION_CHOICES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Counted from the last message of each chat; checked every few hours. A shopper who deletes a chat only
                        hides it for themselves, the store and staff keep it until this runs.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" size="sm" disabled={!form.formState.isDirty || form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
                    Save
                  </Button>
                  {data.retention_months ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={purging || data.due_count === 0}
                      onClick={() => void purgeNow()}
                    >
                      {purging ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                      Delete {data.due_count} old chat{data.due_count === 1 ? "" : "s"} now
                    </Button>
                  ) : null}
                </div>
                {data.last_purge_at ? (
                  <p className="m-0 text-xs text-muted-foreground">
                    Last clean-up {new Date(data.last_purge_at).toLocaleString()} — deleted {data.last_purge_count} chat
                    {data.last_purge_count === 1 ? "" : "s"}.
                  </p>
                ) : null}
              </form>
            </Form>

            <section className="flex flex-col gap-2 rounded-xl border border-border/70 bg-muted/30 p-4">
              <h3 className="m-0 text-sm font-semibold">Backup</h3>
              <p className="m-0 text-xs text-muted-foreground">
                {data.totals.chats} chat{data.totals.chats === 1 ? "" : "s"} · {data.totals.messages} message
                {data.totals.messages === 1 ? "" : "s"}. Each row or entry has the shopper's name, email and phone, the
                store, the product link and the full conversation.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="gap-1.5" disabled={exporting !== null} onClick={() => void exportChats("json")}>
                  {exporting === "json" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                  JSON (for training)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  disabled={exporting !== null}
                  onClick={() => void exportChats("csv")}
                >
                  {exporting === "csv" ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                  CSV (spreadsheet)
                </Button>
              </div>
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
