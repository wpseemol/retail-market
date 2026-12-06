/** Social networks shown in the top bar and footer, in the default order. */
export const SOCIAL_LINKS = [
  { key: "facebook", icon: "/icons/fb.svg", label: "Facebook" },
  { key: "twitter", icon: "/icons/Twitter X.svg", label: "Twitter X" },
  { key: "youtube", icon: "/icons/youtube.svg", label: "YouTube" },
  { key: "linkedin", icon: "/icons/linkedIn.svg", label: "LinkedIn" },
  { key: "instagram", icon: "/icons/insta.svg", label: "Instagram" },
] as const;

export type SocialKey = (typeof SOCIAL_LINKS)[number]["key"];

/** Full ordered list following the super-admin order (unknown keys dropped, missing ones appended). */
export function orderSocialLinks(order: readonly string[] | undefined) {
  const byKey = new Map<string, (typeof SOCIAL_LINKS)[number]>(SOCIAL_LINKS.map((item) => [item.key, item]));
  const seen = new Set<string>();
  const result: (typeof SOCIAL_LINKS)[number][] = [];
  for (const key of [...(order ?? []), ...SOCIAL_LINKS.map((item) => item.key)]) {
    const item = byKey.get(key);
    if (item && !seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}
