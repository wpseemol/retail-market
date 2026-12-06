/** Storefront social icons, in their default order. */
export const SOCIAL_KEYS = ["facebook", "twitter", "youtube", "linkedin", "instagram"] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];

/** Stored CSV → full ordered list (unknown keys dropped, duplicates ignored, missing keys appended). */
export function normalizeSocialOrder(value: string | readonly string[] | null | undefined): SocialKey[] {
  const raw = typeof value === "string" ? value.split(",") : (value ?? []);
  const seen = new Set<SocialKey>();
  for (const item of raw) {
    const key = item.trim() as SocialKey;
    if ((SOCIAL_KEYS as readonly string[]).includes(key)) seen.add(key);
  }
  for (const key of SOCIAL_KEYS) seen.add(key);
  return [...seen];
}
