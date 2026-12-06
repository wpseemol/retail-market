import { z } from "zod";
import { findUnsafeInputReason } from "./safeInput";

export const SOCIAL_NETWORKS = [
  { key: "facebook", label: "Facebook", field: "social_facebook", placeholder: "https://facebook.com/yourpage" },
  { key: "twitter", label: "X / Twitter", field: "social_twitter", placeholder: "https://x.com/yourhandle" },
  { key: "youtube", label: "YouTube", field: "social_youtube", placeholder: "https://youtube.com/@yourchannel" },
  { key: "linkedin", label: "LinkedIn", field: "social_linkedin", placeholder: "https://linkedin.com/company/yourcompany" },
  { key: "instagram", label: "Instagram", field: "social_instagram", placeholder: "https://instagram.com/yourhandle" },
] as const;

export type SocialKey = (typeof SOCIAL_NETWORKS)[number]["key"];

/** Empty is allowed (the icon is then hidden); otherwise a safe http(s) link. */
const socialUrlField = z
  .string()
  .trim()
  .max(300, "Link must be at most 300 characters")
  .superRefine((value, ctx) => {
    if (!value) return;
    const unsafe = findUnsafeInputReason(value);
    if (unsafe) {
      ctx.addIssue({ code: "custom", message: unsafe });
      return;
    }
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("protocol");
    } catch {
      ctx.addIssue({ code: "custom", message: "Enter a full link starting with https://" });
    }
  });

export const socialLinksFormSchema = z.object({
  facebook: socialUrlField,
  twitter: socialUrlField,
  youtube: socialUrlField,
  linkedin: socialUrlField,
  instagram: socialUrlField,
});

export type SocialLinksFormValues = z.infer<typeof socialLinksFormSchema>;
