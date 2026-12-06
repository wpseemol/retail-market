"use server";

import { signOut } from "@/auth";
import { auth } from "@/auth";
import { appKeyRecord, SERVER_API_URL, type ApiUser } from "@/lib/api";
import { backendFetch } from "@/lib/session";
import { readServerSessionToken } from "@/lib/sessionToken";

export type AuthActionResult =
  | {
      ok: true;
      user: ApiUser;
      message?: string;
    }
  | {
      ok: false;
      message: string;
      code?: string;
      errors?: Record<string, string[] | undefined>;
      status: number;
    };

export async function logoutAction(): Promise<{ ok: true }> {
  const token = await readServerSessionToken().catch(() => null);
  const refreshToken = typeof token?.refreshToken === "string" ? token.refreshToken : "";
  const accessToken = typeof token?.accessToken === "string" ? token.accessToken : "";
  if (refreshToken || accessToken) {
    // Revoke the backend session so a copied cookie stops working too.
    await backendFetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      accessToken: accessToken || null,
    }).catch(() => undefined);
  }
  await signOut({ redirect: false });
  return { ok: true };
}

export async function getSessionAction(): Promise<{
  authenticated: boolean;
  user: ApiUser | null;
}> {
  const session = await auth();
  if (!session?.backendUser || session.error === "RefreshTokenError") {
    return { authenticated: false, user: null };
  }
  return { authenticated: true, user: session.backendUser };
}

/** Re-fetch `/api/auth/me` for profile/avatar updates (Redux + UI). */
export async function syncSessionUserAction(): Promise<AuthActionResult> {
  const session = await auth();
  const token = session?.backendUser ? await readServerSessionToken() : null;
  const accessToken = typeof token?.accessToken === "string" ? token.accessToken : "";
  if (!accessToken) {
    return { ok: false, message: "Not authenticated", status: 401 };
  }

  const upstream = await fetch(`${SERVER_API_URL}/api/auth/me`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...appKeyRecord(),
    },
  });

  const data = (await upstream.json().catch(() => ({}))) as {
    user?: ApiUser;
    message?: string;
  };

  if (!upstream.ok || !data.user) {
    return {
      ok: false,
      message: data.message ?? "Failed to refresh profile",
      status: upstream.status,
    };
  }

  return { ok: true, user: data.user };
}
