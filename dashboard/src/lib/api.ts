const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(
  /\/$/,
  "",
) ?? "http://localhost:8001";

export type StaffRole = "super_admin" | "admin" | "moderator" | "vendor";

export type StaffUser = {
  id: string;
  first_name: string;
  last_name: string;
  username?: string | null;
  email: string;
  phone?: string | null;
  role: StaffRole;
  status: string;
  avatar_id?: string | null;
  avatar_preset?: string | null;
  avatar?: { id: string; path: string } | null;
  /** Authenticator 2FA confirmed. */
  two_factor_enabled?: boolean;
  /** Policy requires 2FA for this role (super_admin / admin). */
  two_factor_required?: boolean;
};

export type {
  ManagedUser,
  UserRole,
  UserStatus,
} from "./users";

export {
  USER_ROLES,
  USER_STATUSES,
  RESTRICT_STATUSES,
} from "./users";

import {
  clearStaffSessionStorage,
  readStaffAccessToken,
  readStaffRefreshToken,
  writeStaffTokens,
} from "./authKeys";
import { useAuthStore } from "../store/auth";

type ApiOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  /** Skip refresh+retry (used by the refresh call itself). */
  skipRefresh?: boolean;
  /** Double-submit CSRF for auth forms — sent as `X-CSRF-Token`. */
  csrfToken?: string | null;
};

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function bearerHeaders(token: string | null): Record<string, string> {
  if (!token) return {};
  const value = token.trim();
  if (!value) return {};
  return {
    Authorization: `Bearer ${value}`,
    "X-Staff-Token": value,
  };
}

function readStoredAccessToken() {
  return readStaffAccessToken();
}

function readStoredRefreshToken() {
  return readStaffRefreshToken();
}

function persistTokens(accessToken: string, refreshToken?: string | null) {
  writeStaffTokens(accessToken, refreshToken);

  const state = useAuthStore.getState();
  if (state.user) {
    state.setSession(
      accessToken,
      state.user,
      refreshToken ?? state.refreshToken,
    );
  }
}

/** Secure logout: clear tokens and force login (used when refresh expires). */
export function forceLogout(reason?: string) {
  clearStaffSessionStorage();

  useAuthStore.getState().logout();

  if (typeof window === "undefined") return;
  if (window.location.pathname.includes("/login")) return;

  const params = new URLSearchParams();
  if (reason) params.set("reason", reason);
  const qs = params.toString();
  window.location.assign(qs ? `/login?${qs}` : "/login");
}

/** User-initiated logout: revoke the server session, then clear local tokens. */
export async function signOutStaff(): Promise<void> {
  const refreshToken = readStoredRefreshToken();
  const accessToken = useAuthStore.getState().token;
  if (refreshToken || accessToken) {
    try {
      await fetch(`${API_URL}/api/dashboard/auth/logout`, {
        method: "POST",
        keepalive: true,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...bearerHeaders(accessToken),
        },
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      });
    } catch {
      /* offline — local tokens are still cleared below */
    }
  }
  clearStaffSessionStorage();
  useAuthStore.getState().logout();
}

let refreshPromise: Promise<string | null> | null = null;

/**
 * Refresh staff access token.
 * Returns null and caller must logout when refresh token is missing/expired/revoked.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = readStoredRefreshToken();
    if (!refreshToken) return null;

    try {
      const response = await fetch(`${API_URL}/api/dashboard/auth/refresh`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refreshToken }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        accessToken?: string;
        token?: string;
        refreshToken?: string;
        message?: string;
        code?: string;
      };

      if (!response.ok) return null;

      const accessToken = data.accessToken ?? data.token;
      if (!accessToken || !data.refreshToken) {
        // Require rotated refresh token for secure staff sessions.
        return null;
      }

      persistTokens(accessToken, data.refreshToken);
      return accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function requestJson(
  path: string,
  options: ApiOptions,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...bearerHeaders(token),
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const csrf = options.csrfToken?.trim();
  if (csrf) {
    headers["X-CSRF-Token"] = csrf;
  }

  return fetch(`${API_URL}${path}`, {
    method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
    headers,
    credentials: "include",
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

export async function apiFetch<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const initialToken =
    options.token !== undefined ? options.token : readStoredAccessToken();

  let response = await requestJson(path, options, initialToken);
  let data = (await response.json().catch(() => ({}))) as {
    message?: string;
    code?: string;
  };

  if (response.status === 401 && data.code === "API_KEY_REQUIRED") {
    throw new ApiError(
      data.message ?? "A valid public key and secret key are required.",
      401,
      data.code,
    );
  }

  if (
    response.status === 401 &&
    !options.skipRefresh &&
    !path.includes("/auth/login") &&
    !path.includes("/auth/refresh")
  ) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      response = await requestJson(path, options, newToken);
      data = (await response.json().catch(() => ({}))) as {
        message?: string;
        code?: string;
      };
    } else {
      // Refresh missing/expired/revoked → hard logout (secure).
      forceLogout("session_expired");
      throw new ApiError(
        data.message ?? "Session expired — please log in again",
        401,
        data.code ?? "SESSION_EXPIRED",
      );
    }
  }

  if (!response.ok) {
    throw new ApiError(data.message ?? "Request failed", response.status, data.code);
  }

  return data as T;
}

/** Multipart upload (do not set Content-Type — browser sets boundary). */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: { method?: string; token?: string | null; skipRefresh?: boolean } = {},
): Promise<T> {
  const initialToken =
    options.token !== undefined ? options.token : readStoredAccessToken();

  async function send(token: string | null) {
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...bearerHeaders(token),
    };
    return fetch(`${API_URL}${path}`, {
      method: options.method ?? "POST",
      headers,
      body: formData,
    });
  }

  let response = await send(initialToken);
  let data = (await response.json().catch(() => ({}))) as {
    message?: string;
    code?: string;
  };

  if (response.status === 401 && data.code === "API_KEY_REQUIRED") {
    throw new ApiError(
      data.message ?? "A valid public key and secret key are required.",
      401,
      data.code,
    );
  }

  if (response.status === 401 && !options.skipRefresh) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      response = await send(newToken);
      data = (await response.json().catch(() => ({}))) as {
        message?: string;
        code?: string;
      };
    } else {
      forceLogout("session_expired");
      throw new ApiError(
        data.message ?? "Session expired — please log in again",
        401,
        data.code ?? "SESSION_EXPIRED",
      );
    }
  }

  if (!response.ok) {
    throw new ApiError(data.message ?? "Upload failed", response.status, data.code);
  }

  return data as T;
}

/** GET a file (CSV, …) with the staff token; returns the blob and the server's file name. */
export async function apiDownload(
  path: string,
  options: { token?: string | null } = {},
): Promise<{ blob: Blob; filename: string | null }> {
  const initialToken =
    options.token !== undefined ? options.token : readStoredAccessToken();

  const send = (token: string | null) =>
    fetch(`${API_URL}${path}`, {
      headers: bearerHeaders(token),
    });

  let response = await send(initialToken);
  if (response.status === 401) {
    const denied = (await response.clone().json().catch(() => ({}))) as {
      message?: string;
      code?: string;
    };
    if (denied.code === "API_KEY_REQUIRED") {
      throw new ApiError(
        denied.message ?? "A valid public key and secret key are required.",
        401,
        denied.code,
      );
    }
    const newToken = await refreshAccessToken();
    if (!newToken) {
      forceLogout("session_expired");
      throw new ApiError("Session expired — please log in again", 401, "SESSION_EXPIRED");
    }
    response = await send(newToken);
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      message?: string;
      code?: string;
    };
    throw new ApiError(data.message ?? "Download failed", response.status, data.code);
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? null;
  return { blob: await response.blob(), filename };
}

export { API_URL };
