const AUTH_PATHS = new Set(["/login", "/register"]);

/** Same-origin path to return to after login/sign-up; falls back to /account. */
export function safeNextPath(raw: string | null | undefined, fallback = "/account") {
  // Browsers drop tabs/newlines and treat `\` as `/`, so `/\t/evil.com` becomes `//evil.com`.
  if (!raw || raw.length > 2048 || !raw.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(raw)) {
    return fallback;
  }
  if (raw.startsWith("//")) return fallback;
  try {
    const probe = new URL(raw, "https://same-origin.invalid");
    if (probe.origin !== "https://same-origin.invalid") return fallback;
  } catch {
    return fallback;
  }
  const pathname = raw.split(/[?#]/)[0];
  if (AUTH_PATHS.has(pathname) || pathname.startsWith("/auth/")) return fallback;
  return raw;
}

/** Link to the other auth page, keeping a valid ?next= so the user still lands where they started. */
export function authSwitchHref(target: "/login" | "/register", next: string | null) {
  const safe = safeNextPath(next, "");
  return safe ? `${target}?next=${encodeURIComponent(safe)}` : target;
}
