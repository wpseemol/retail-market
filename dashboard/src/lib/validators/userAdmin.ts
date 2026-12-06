import { z } from "zod";
import { withSafeInput } from "./safeInput";

/** The super admin's own proof: authenticator code (2FA on) or login password (2FA off). */
const confirmField = z
  .string()
  .trim()
  .min(1, "Enter your authenticator code or password to confirm")
  .max(128, "Too long");

const optionalPhone = z.union([
  z.literal(""),
  withSafeInput(
    z
      .string()
      .trim()
      .max(30)
      .regex(/^\+?[0-9][0-9\s-]{5,28}$/, "Enter a valid phone number, e.g. +8801700000000"),
  ),
]);

export const createUserFormSchema = z.object({
  first_name: withSafeInput(z.string().trim().min(1, "First name is required").max(100)),
  last_name: withSafeInput(z.string().trim().min(1, "Last name is required").max(100)),
  email: withSafeInput(z.string().trim().email("Enter a valid email").max(255)),
  phone: optionalPhone,
  username: z.union([
    z.literal(""),
    withSafeInput(
      z
        .string()
        .trim()
        .min(3, "Username must be at least 3 characters")
        .max(50)
        .regex(/^[a-zA-Z0-9._-]+$/, "Letters, numbers, dot, underscore and hyphen only"),
    ),
  ]),
  password: withSafeInput(z.string().min(8, "Password must be at least 8 characters").max(128)),
  role: z.enum(["super_admin", "admin", "moderator", "vendor", "customer"]),
  status: z.enum(["active", "inactive"]),
  confirm: confirmField,
});
export type CreateUserFormValues = z.infer<typeof createUserFormSchema>;

export const verifyUserFormSchema = z
  .object({
    email: z.boolean(),
    phone: z.boolean(),
    confirm: confirmField,
  })
  .refine((v) => v.email || v.phone, { path: ["email"], message: "Choose email, phone or both" });
export type VerifyUserFormValues = z.infer<typeof verifyUserFormSchema>;
