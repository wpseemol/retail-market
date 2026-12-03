"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import AuthInput from "@/components/auth/AuthInput";
import { LockIcon } from "@/components/auth/icons";
import { apiFetch, ApiError, type ApiUser } from "@/lib/api";
import {
  createSetPasswordSchema,
  validateSetPasswordForm,
  type SetPasswordInput,
} from "@/lib/validators/customerAuth";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/components/ui/form";

type Props = {
  user: ApiUser;
  onUserChange: (user: ApiUser) => void | Promise<void>;
};

export default function AccountPassword({ user, onUserChange }: Props) {
  const isSocial = Boolean(user.provider_name);
  // Old JWTs may omit has_password — email accounts require current; social first-set does not.
  const [requireCurrent, setRequireCurrent] = useState(
    () => user.has_password ?? !isSocial,
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (user.has_password !== undefined && requireCurrent !== user.has_password) {
    setRequireCurrent(user.has_password);
  }

  const schema = useMemo(
    () => createSetPasswordSchema(requireCurrent),
    [requireCurrent],
  );

  const form = useForm<SetPasswordInput>({
    resolver: zodResolver(schema),
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
    mode: "onBlur",
    reValidateMode: "onChange",
  });

  useEffect(() => {
    form.reset({
      current_password: "",
      new_password: "",
      confirm_password: "",
    });
    setError(null);
  }, [requireCurrent]); // eslint-disable-line react-hooks/exhaustive-deps -- reset when set vs change mode flips

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    setSuccess(null);

    const validated = validateSetPasswordForm(values, { requireCurrent });
    if (!validated.success) {
      for (const key of Object.keys(validated.errors) as (keyof SetPasswordInput)[]) {
        const msg = validated.errors[key];
        if (msg) form.setError(key, { message: msg });
      }
      setError("Please fix the highlighted fields");
      return;
    }

    setSaving(true);
    try {
      const data = await apiFetch<{ user: ApiUser; message?: string }>(
        "/api/auth/me/password",
        {
          method: "POST",
          body: validated.data,
        },
      );
      await onUserChange(data.user);
      setRequireCurrent(true);
      setSuccess(
        data.message ??
          (requireCurrent
            ? "Password updated"
            : "Password set — you can also sign in with email and password"),
      );
      form.reset({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "CURRENT_PASSWORD_REQUIRED") {
          setRequireCurrent(true);
          form.setError("current_password", {
            message: "Current password is required",
          });
        }
        if (err.errors) {
          for (const key of Object.keys(err.errors) as (keyof SetPasswordInput)[]) {
            const msg = err.errors[key]?.[0];
            if (msg) form.setError(key, { message: msg });
          }
        }
        setError(err.message);
      } else {
        setError("Could not update password");
      }
    } finally {
      setSaving(false);
    }
  });

  return (
    <section
      aria-labelledby="password-heading"
      className="min-w-0 overflow-hidden rounded-2xl border border-border-default bg-bg-surface p-4 shadow-sm sm:p-5"
    >
      <h2
        id="password-heading"
        className="relative m-0 inline-block pb-1.5 text-base font-semibold text-text-primary sm:text-lg"
      >
        {requireCurrent ? "Change password" : "Set a password"}
        <span className="absolute bottom-0 left-0 h-0.5 w-6 bg-brand-primary" />
      </h2>
      <p className="mt-1.5 text-sm text-text-secondary">
        {requireCurrent
          ? isSocial
            ? "Update your password. You can still sign in with Google."
            : "Use a strong password to keep your account secure."
          : "Optional for Google sign-in. After you set one, you can use email and password too."}
      </p>

      <Form {...form}>
        <form
          onSubmit={onSubmit}
          className="mt-4 flex min-w-0 flex-col gap-3"
          noValidate
        >
          {requireCurrent ? (
            <FormField
              control={form.control}
              name="current_password"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <AuthInput
                      {...field}
                      name="current_password"
                      type="password"
                      autoComplete="current-password"
                      label="Current password"
                      placeholder="Enter current password"
                      leadingIcon={<LockIcon />}
                      showPasswordToggle
                      required
                      error={form.formState.errors.current_password?.message}
                    />
                  </FormControl>
                  <FormMessage className="sr-only" />
                </FormItem>
              )}
            />
          ) : null}

          <FormField
            control={form.control}
            name="new_password"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <AuthInput
                    {...field}
                    name="new_password"
                    type="password"
                    autoComplete="new-password"
                    label={requireCurrent ? "New password" : "Password"}
                    placeholder="At least 8 characters"
                    leadingIcon={<LockIcon />}
                    showPasswordToggle
                    required
                    error={form.formState.errors.new_password?.message}
                  />
                </FormControl>
                <FormMessage className="sr-only" />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="confirm_password"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <AuthInput
                    {...field}
                    name="confirm_password"
                    type="password"
                    autoComplete="new-password"
                    label="Confirm password"
                    placeholder="Re-enter password"
                    leadingIcon={<LockIcon />}
                    showPasswordToggle
                    required
                    error={form.formState.errors.confirm_password?.message}
                  />
                </FormControl>
                <FormMessage className="sr-only" />
              </FormItem>
            )}
          />

          {error ? (
            <p
              className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-600 dark:text-rose-400"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          {success ? (
            <p
              className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400"
              role="status"
            >
              {success}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 w-fit min-w-32 items-center justify-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-white hover:bg-brand-hover transition-colors cursor-pointer disabled:opacity-60"
          >
            {saving
              ? "Saving…"
              : requireCurrent
                ? "Update password"
                : "Set password"}
          </button>
        </form>
      </Form>
    </section>
  );
}
