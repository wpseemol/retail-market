"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import AccountProfile from "@/components/account/AccountProfile";
import { useAppSelector } from "@/store/hooks";
import { selectAuthUser } from "@/store/authSlice";

/**
 * Profile is client-rendered from the SSR-seeded Redux user + Auth.js session.
 * A second server `auth()` here used to hang the content pane on overnight
 * token refresh (sidebar stayed up because it lives in the client layout).
 * Route access is still enforced by `proxy.ts`.
 */
export default function AccountPage() {
  const router = useRouter();
  const { data, status } = useSession();
  const reduxUser = useAppSelector(selectAuthUser);

  const sessionUser =
    data?.backendUser && data.error !== "RefreshTokenError"
      ? data.backendUser
      : null;
  const user = sessionUser ?? reduxUser;

  useEffect(() => {
    if (status === "loading") return;
    if (data?.error === "RefreshTokenError" || (!user && status === "unauthenticated")) {
      router.replace("/login?next=/account");
    }
  }, [status, data?.error, user, router]);

  if (!user) {
    return (
      <main className="min-w-0 flex-1 overflow-x-hidden" aria-busy="true" aria-label="Loading account">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-3 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-sm sm:p-5">
            <div className="size-14 shrink-0 animate-pulse rounded-full bg-bg-subtle sm:size-16" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-5 w-40 max-w-full animate-pulse rounded bg-bg-subtle" />
              <div className="h-4 w-56 max-w-full animate-pulse rounded bg-bg-subtle" />
            </div>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-sm sm:p-5">
              <div className="h-5 w-36 animate-pulse rounded bg-bg-subtle" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="h-10 animate-pulse rounded bg-bg-subtle" />
                <div className="h-10 animate-pulse rounded bg-bg-subtle" />
              </div>
              <div className="h-10 animate-pulse rounded bg-bg-subtle" />
            </div>
            <div className="space-y-3 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-sm sm:p-5">
              <div className="h-5 w-40 animate-pulse rounded bg-bg-subtle" />
              <div className="h-16 animate-pulse rounded bg-bg-subtle" />
              <div className="h-16 animate-pulse rounded bg-bg-subtle" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  return <AccountProfile initialUser={user} />;
}
