import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import { backendFetch } from "@/lib/session";
import { readSessionToken } from "@/lib/sessionToken";
import type { AuthTokenResponse } from "@/lib/api";

type RouteContext = { params: Promise<{ path: string[] }> };

/** Customer token must only reach storefront routes, and never via `..` tricks. */
function isAllowedPath(path: string[]) {
  if (path.length === 0) return false;
  if (path[0]?.toLowerCase() === "dashboard") return false;
  return path.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== ".." &&
      !/[\\/\u0000-\u001f\u007f]/.test(segment),
  );
}

/**
 * BFF: attach backend accessToken from Auth.js JWT cookie.
 * On 401, rotate via backend refresh once for this request.
 * Auth.js jwt callback also refreshes on the next session read.
 */
async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  if (!isAllowedPath(path)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }
  const targetPath = `/api/${path.map(encodeURIComponent).join("/")}`;
  const search = new URL(request.url).search;

  // Lets Auth.js refresh an expired access token and rewrite the cookie.
  await auth();
  const token = await readSessionToken(request);
  const accessToken =
    typeof token?.accessToken === "string" ? token.accessToken : undefined;
  const refreshToken =
    typeof token?.refreshToken === "string" ? token.refreshToken : undefined;

  const method = request.method;
  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : await request.arrayBuffer();

  const contentType = request.headers.get("content-type") ?? undefined;
  const csrfToken = request.headers.get("x-csrf-token") ?? undefined;
  // Shopper IP is attached in `backendFetch` via PROXY_IP_SECRET. Do not copy
  // the raw X-Forwarded-For header — the caller can set that themselves.
  const forwardHeaders: Record<string, string> = {
    ...(contentType ? { "Content-Type": contentType } : {}),
    ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
  };

  let bearer = accessToken;

  let upstream = await backendFetch(`${targetPath}${search}`, {
    method,
    body,
    accessToken: bearer,
    headers: forwardHeaders,
  });

  if (upstream.status === 401 && refreshToken) {
    const refreshed = await backendFetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    if (!refreshed.ok) {
      return NextResponse.json({ message: "Session expired" }, { status: 401 });
    }

    const data = (await refreshed.json()) as AuthTokenResponse;
    bearer = data.accessToken ?? data.token;

    upstream = await backendFetch(`${targetPath}${search}`, {
      method,
      body,
      accessToken: bearer,
      headers: forwardHeaders,
    });
  }

  const status = upstream.status;
  const noBody = status === 204 || status === 205 || status === 304;
  const payload = noBody ? null : await upstream.arrayBuffer();
  const headers = new Headers();
  if (!noBody) {
    headers.set(
      "Content-Type",
      upstream.headers.get("Content-Type") ?? "application/json",
    );
  }
  // Forward CSRF cookie from the API when issuing tokens.
  const setCookies =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : [];
  for (const cookie of setCookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new NextResponse(payload, { status, headers });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
