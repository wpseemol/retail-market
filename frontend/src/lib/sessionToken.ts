import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

/** HTTPS (including Vercel’s forwarded proto) uses the `__Secure-` session cookie. */
export function isSecureSessionCookie(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() === "https";
  }
  return request.nextUrl.protocol === "https:";
}

/** Cookie name Auth.js sets, which is also the JWT salt. */
export function sessionCookieName(secure: boolean) {
  return `${secure ? "__Secure-" : ""}authjs.session-token`;
}

/**
 * Server Actions / Server Components: read backend tokens from the encrypted
 * Auth.js cookie. Tokens are never put on the client-visible session.
 */
export async function readServerSessionToken() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-proto");
  const secureCookie = forwarded
    ? forwarded.split(",")[0]?.trim() === "https"
    : process.env.NODE_ENV === "production";
  const cookieName = sessionCookieName(secureCookie);
  return getToken({
    req: { headers: h },
    secret: process.env.AUTH_SECRET,
    secureCookie,
    cookieName,
    salt: cookieName,
  });
}

/** Read the Auth.js login cookie. `getToken` defaults to the non-secure name. */
export function readSessionToken(request: NextRequest) {
  const secureCookie = isSecureSessionCookie(request);
  const cookieName = sessionCookieName(secureCookie);
  return getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    secureCookie,
    cookieName,
    salt: cookieName,
  });
}
