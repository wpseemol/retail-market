"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, apiFetch } from "@/lib/api";

/**
 * Confirm popup before a shopper deletes a conversation. The API hides it for this shopper only
 * (`DELETE /api/chat/conversations/:id`); the store keeps its copy until the platform's automatic
 * clean-up removes old chats.
 */
export default function DeleteChatDialog({
  chatId,
  open,
  onOpenChange,
  onDeleted,
}: {
  chatId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: (chatId: string) => void;
}) {
  const { t } = useI18n();
  const copy = t.storeChat.remove;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!chatId) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/chat/conversations/${encodeURIComponent(chatId)}`, { method: "DELETE" });
      onOpenChange(false);
      onDeleted(chatId);
    } catch (err) {
      setError(err instanceof ApiError && err.status !== 404 ? err.message : copy.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md" closeLabel={copy.cancel}>
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="m-0 text-sm text-error" role="alert">
            {error}
          </p>
        ) : null}
        <DialogFooter className="gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={busy}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-lg border border-border-default px-4 text-sm font-medium text-text-primary hover:border-brand-primary disabled:opacity-60"
          >
            {copy.cancel}
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={busy}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-error px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Trash2 className="size-4" aria-hidden="true" />}
            {busy ? copy.deleting : copy.confirm}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
