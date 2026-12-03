"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import AuthInput from "@/components/auth/AuthInput";
import { ApiError, apiFetch, type ApiUser } from "@/lib/api";
import { useAppDispatch } from "@/store/hooks";
import { setSessionUser, setUser } from "@/store/authSlice";
import { logoutSession } from "@/lib/logoutSession";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/lib/validators/customerAuth";
import AccountVerification from "@/components/account/AccountVerification";
import AccountPassword from "@/components/account/AccountPassword";
import AccountAvatarDialog from "@/components/account/AccountAvatarDialog";
import {
  BannerArrowIcon,
  BannerCameraIcon,
  BannerGoogleMark,
  BannerMailIcon,
} from "@/components/account/AccountBannerIcons";
import {
  AvatarPresetSvg,
  isAvatarPresetId,
} from "@/lib/avatarPresets";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

function initials(user: ApiUser) {
  const a = user.first_name?.trim()?.[0] ?? "";
  const b = user.last_name?.trim()?.[0] ?? "";
  const value = `${a}${b}`.toUpperCase();
  return value || user.email.slice(0, 2).toUpperCase();
}

function ProfileAvatarFace({ user }: { user: ApiUser }) {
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
  return <>{initials(user)}</>;
}

function providerLabel(provider?: string | null) {
  if (!provider) return "Email account";
  if (provider === "google") return "Google Account";
  return `${provider} account`;
}

type AccountProfileProps = {
  /** From Auth.js cookie on the server — no client fetch delay. */
  initialUser: ApiUser;
};

/** Stable fingerprint so SSR/HMR re-renders with a new object don't loop setState. */
function userFingerprint(u: ApiUser) {
  return [
    u.id,
    u.email,
    u.first_name,
    u.last_name,
    u.phone ?? "",
    u.gender ?? "",
    u.date_of_birth ?? "",
    u.email_verified_at ?? "",
    u.phone_verified_at ?? "",
    u.avatar_id ?? "",
    u.avatar?.path ?? "",
    u.avatar_preset ?? "",
    u.has_password ? "1" : "0",
  ].join("|");
}

function profileDefaults(user: ApiUser): UpdateProfileInput {
  return {
    first_name: user.first_name ?? "",
    last_name: user.last_name ?? "",
    phone: user.phone ?? "",
    gender: user.gender ?? "",
    date_of_birth: user.date_of_birth ? user.date_of_birth.slice(0, 10) : "",
  };
}

export default function AccountProfile({ initialUser }: AccountProfileProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { update: updateSession } = useSession();
  const [user, setLocalUser] = useState(initialUser);
  const [prevFingerprint, setPrevFingerprint] = useState(() =>
    userFingerprint(initialUser),
  );
  const nextFingerprint = userFingerprint(initialUser);
  if (prevFingerprint !== nextFingerprint) {
    setPrevFingerprint(nextFingerprint);
    setLocalUser(initialUser);
  }
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);

  const form = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: profileDefaults(initialUser),
    mode: "onBlur",
    reValidateMode: "onChange",
  });

  useEffect(() => {
    dispatch(setSessionUser(initialUser));
  }, [dispatch, nextFingerprint]); // eslint-disable-line react-hooks/exhaustive-deps -- fingerprint tracks meaningful user changes

  useEffect(() => {
    form.reset(profileDefaults(user));
  }, [user.id, user.first_name, user.last_name, user.phone, user.gender, user.date_of_birth]); // eslint-disable-line react-hooks/exhaustive-deps -- sync when profile fields change

  const applyUser = async (next: ApiUser) => {
    setLocalUser(next);
    dispatch(setUser(next));
    await updateSession({ backendUser: next });
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    setSuccess(null);

    const gender =
      values.gender === "male" ||
      values.gender === "female" ||
      values.gender === "other"
        ? values.gender
        : null;

    setSaving(true);
    try {
      const data = await apiFetch<{ user: ApiUser }>("/api/auth/me", {
        method: "PATCH",
        body: {
          first_name: values.first_name.trim(),
          last_name: values.last_name.trim(),
          phone: values.phone.trim() || null,
          gender,
          date_of_birth: values.date_of_birth.trim() || null,
        },
      });
      await applyUser(data.user);
      setSuccess("Profile updated successfully");
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        for (const key of Object.keys(err.errors) as (keyof UpdateProfileInput)[]) {
          const msg = err.errors[key]?.[0];
          if (msg) form.setError(key, { message: msg });
        }
      }
      setError(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  });

  const fullName = `${user.first_name} ${user.last_name}`.trim();
  const isGoogle = user.provider_name === "google";

  return (
    <main className="min-w-0 flex-1 overflow-x-hidden">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex min-w-0 flex-col gap-4"
      >
        <section
          aria-labelledby="account-heading"
          className="min-w-0 overflow-hidden rounded-2xl border border-border-default bg-bg-surface p-4 shadow-sm sm:p-5"
        >
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <div className="relative shrink-0">
              <div
                className="flex size-14 items-center justify-center overflow-hidden rounded-full bg-brand-primary text-lg font-bold text-white ring-2 ring-white/90 shadow-sm sm:size-16 dark:ring-white/15"
                aria-hidden
              >
                <ProfileAvatarFace user={user} />
              </div>
              <button
                type="button"
                onClick={() => setAvatarOpen(true)}
                aria-label="Change profile image"
                className="absolute -bottom-0.5 -right-0.5 inline-flex size-8 items-center justify-center rounded-full bg-bg-surface text-brand-primary shadow-sm ring-1 ring-border-default transition-colors hover:text-brand-hover cursor-pointer"
              >
                <BannerCameraIcon className="size-4" />
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <h1
                id="account-heading"
                className="truncate text-lg font-semibold leading-tight text-text-primary sm:text-xl"
              >
                {fullName || "My account"}
              </h1>
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-sm text-text-secondary">
                <BannerMailIcon className="size-3.5 shrink-0 opacity-80" />
                <span className="truncate">{user.email}</span>
              </p>
              <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                  {isGoogle ? <BannerGoogleMark className="size-3.5 shrink-0" /> : null}
                  <span className="truncate">{providerLabel(user.provider_name)}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-semibold text-brand-hover dark:text-brand-deep">
                  <span className="size-1.5 rounded-full bg-brand-primary" aria-hidden />
                  {user.status === "active" ? "Active" : user.status}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void logoutSession(dispatch).then(() => {
                  router.push("/login");
                });
              }}
              className="hidden shrink-0 items-center gap-1.5 rounded-md border border-border-default bg-bg-surface px-3 py-2 text-sm font-semibold text-text-primary transition-colors hover:text-brand-primary cursor-pointer sm:inline-flex"
            >
              Log out
              <BannerArrowIcon className="size-4" />
            </button>
          </div>
        </section>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: 0.03, ease: "easeOut" }}
            aria-labelledby="details-heading"
            className="min-w-0 overflow-hidden rounded-2xl border border-border-default bg-bg-surface p-4 shadow-sm sm:p-5"
          >
            <h2
              id="details-heading"
              className="relative m-0 inline-block pb-1.5 text-base font-semibold text-text-primary sm:text-lg"
            >
              Personal details
              <span className="absolute bottom-0 left-0 h-0.5 w-6 bg-brand-primary" />
            </h2>
            <p className="mt-1.5 text-sm text-text-secondary">
              Keep your shopper profile up to date for orders and delivery.
            </p>

            <Form {...form}>
              <form
                onSubmit={onSubmit}
                className="mt-4 flex min-w-0 flex-col gap-3"
                noValidate
              >
                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="first_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <AuthInput
                            {...field}
                            name="first_name"
                            label="First name"
                            autoComplete="given-name"
                            maxLength={100}
                            required
                            error={form.formState.errors.first_name?.message}
                          />
                        </FormControl>
                        <FormMessage className="sr-only" />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="last_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <AuthInput
                            {...field}
                            name="last_name"
                            label="Last name"
                            autoComplete="family-name"
                            maxLength={100}
                            required
                            error={form.formState.errors.last_name?.message}
                          />
                        </FormControl>
                        <FormMessage className="sr-only" />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <AuthInput
                          {...field}
                          name="phone"
                          label="Phone"
                          type="tel"
                          autoComplete="tel"
                          maxLength={30}
                          placeholder="Optional"
                          error={form.formState.errors.phone?.message}
                        />
                      </FormControl>
                      <FormMessage className="sr-only" />
                    </FormItem>
                  )}
                />

                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="gender"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Gender</FormLabel>
                        <FormControl>
                          <select
                            {...field}
                            className={`h-11 w-full rounded border bg-bg-surface px-3.5 text-sm text-text-primary outline-none transition-colors focus:border-brand-primary ${
                              form.formState.errors.gender
                                ? "border-rose-500 focus:border-rose-500"
                                : "border-border-default"
                            }`}
                          >
                            <option value="">Prefer not to say</option>
                            <option value="male">Male</option>
                            <option value="female">Female</option>
                            <option value="other">Other</option>
                          </select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="date_of_birth"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <AuthInput
                            {...field}
                            name="date_of_birth"
                            label="Date of birth"
                            type="date"
                            error={form.formState.errors.date_of_birth?.message}
                          />
                        </FormControl>
                        <FormMessage className="sr-only" />
                      </FormItem>
                    )}
                  />
                </div>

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

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-10 min-w-32 items-center justify-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(0,178,7,0.22)] hover:bg-brand-hover transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {saving ? "Saving…" : "Save details"}
                  </button>
                  <Link
                    href="/"
                    className="inline-flex h-10 items-center rounded-md border border-border-default bg-bg-surface px-3 text-sm font-semibold text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary"
                  >
                    Back to shop
                  </Link>
                </div>
              </form>
            </Form>
          </motion.section>

          <div className="flex min-w-0 flex-col gap-4">
            <AccountVerification
              user={user}
              onUserChange={async (next) => {
                await applyUser(next);
              }}
            />
            <AccountPassword
              user={user}
              onUserChange={async (next) => {
                await applyUser(next);
              }}
            />
          </div>
        </div>
      </motion.div>

      <AccountAvatarDialog
        open={avatarOpen}
        onOpenChange={setAvatarOpen}
        user={user}
        onUserChange={applyUser}
      />
    </main>
  );
}
