"use client";

import { type ChangeEvent, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch, apiUpload, ApiError, type ApiUser } from "@/lib/api";
import {
  AVATAR_ALLOWED_MIMES,
  AVATAR_MAX_BYTES,
  validateAvatarFile,
} from "@/lib/validators/avatarImage";
import {
  AVATAR_PRESET_IDS,
  AvatarPresetSvg,
  isAvatarPresetId,
  type AvatarPresetId,
} from "@/lib/avatarPresets";
import { BannerCameraIcon } from "@/components/account/AccountBannerIcons";

function initials(user: ApiUser) {
  const a = user.first_name?.trim()?.[0] ?? "";
  const b = user.last_name?.trim()?.[0] ?? "";
  const value = `${a}${b}`.toUpperCase();
  return value || user.email.slice(0, 2).toUpperCase();
}

function PreviewFace({ user }: { user: ApiUser }) {
  if (user.avatar?.path) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={user.avatar_id ?? user.avatar.path}
        src={user.avatar.path}
        alt=""
        className="size-full object-cover"
      />
    );
  }
  if (user.avatar_preset && isAvatarPresetId(user.avatar_preset)) {
    return <AvatarPresetSvg id={user.avatar_preset} className="size-full" />;
  }
  return (
    <span className="text-xl font-bold text-white">{initials(user)}</span>
  );
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: ApiUser;
  onUserChange: (user: ApiUser) => void | Promise<void>;
};

export default function AccountAvatarDialog({
  open,
  onOpenChange,
  user,
  onUserChange,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [presetSaving, setPresetSaving] = useState<string | null>(null);
  const busy = uploading || Boolean(presetSaving);

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError(null);
    setSuccess(null);

    const checked = await validateAvatarFile(file);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }

    const formData = new FormData();
    formData.append("avatar", file);

    setUploading(true);
    try {
      const data = await apiUpload<{ user: ApiUser }>(
        "/api/auth/me/avatar",
        formData,
      );
      await onUserChange(data.user);
      setSuccess("Profile image updated");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handlePresetSelect = async (id: AvatarPresetId) => {
    if (busy) return;
    setError(null);
    setSuccess(null);
    setPresetSaving(id);
    try {
      const data = await apiFetch<{ user: ApiUser }>("/api/auth/me", {
        method: "PATCH",
        body: { avatar_preset: id },
      });
      await onUserChange(data.user);
      setSuccess("Avatar updated");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to set avatar");
    } finally {
      setPresetSaving(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        onOpenChange(next);
        if (!next) {
          setError(null);
          setSuccess(null);
        }
      }}
    >
      <DialogContent
        closeLabel="Close avatar picker"
        className="sm:max-w-md gap-4 overflow-x-hidden"
      >
        <DialogHeader>
          <DialogTitle>Change avatar</DialogTitle>
          <DialogDescription>
            Upload a photo or pick a built-in avatar. JPEG, PNG, WebP, or GIF ·
            max {Math.floor(AVATAR_MAX_BYTES / (1024 * 1024))} MB · always
            resized on the server.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-4">
          <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-primary text-white ring-2 ring-border-default">
            <PreviewFace user={user} />
            {busy ? (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40">
                <span
                  className="size-5 animate-spin rounded-full border-2 border-white/30 border-t-white"
                  aria-hidden
                />
                <span className="sr-only">Updating avatar</span>
              </span>
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            <input
              ref={inputRef}
              type="file"
              accept={AVATAR_ALLOWED_MIMES.join(",")}
              className="sr-only"
              onChange={(e) => void handleUpload(e)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-border-default bg-bg-surface px-3 text-sm font-semibold text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary disabled:opacity-60 cursor-pointer"
            >
              <BannerCameraIcon className="size-4" />
              {uploading ? "Uploading…" : "Upload photo"}
            </button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-text-secondary">
            Or choose a built-in avatar
          </p>
          <div className="grid max-w-full grid-cols-4 gap-2 sm:grid-cols-6">
            {AVATAR_PRESET_IDS.map((id) => {
              const isSelected =
                !user.avatar?.path && user.avatar_preset === id;
              const isSaving = presetSaving === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={id}
                  disabled={busy}
                  onClick={() => void handlePresetSelect(id)}
                  aria-pressed={isSelected}
                  aria-label={`Use ${id} avatar`}
                  className={`relative mx-auto flex size-11 items-center justify-center overflow-hidden rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/60 disabled:opacity-60 cursor-pointer sm:size-12 ${
                    isSelected
                      ? "ring-2 ring-brand-primary ring-offset-2 ring-offset-bg-surface"
                      : "ring-1 ring-border-default/60 hover:ring-brand-primary/40"
                  }`}
                >
                  <AvatarPresetSvg id={id} className="size-11 sm:size-12" />
                  {isSaving ? (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-bg-surface/60">
                      <span className="size-3.5 animate-spin rounded-full border-2 border-brand-primary border-t-transparent" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {error ? (
          <p className="text-sm text-rose-600" role="alert">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="text-sm text-emerald-700 dark:text-emerald-400" role="status">
            {success}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
