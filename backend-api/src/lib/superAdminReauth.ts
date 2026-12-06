import { prisma } from "./prisma.js";
import { verifyPassword } from "./password.js";
import { decryptSecret } from "./secretBox.js";
import { consumeRecoveryCode, isTwoFactorEnabled, verifyTotpCode } from "./totp.js";

/**
 * Extra proof a super admin must give before marking someone verified without OTP:
 * - authenticator on  → current authenticator code (or a recovery code)
 * - authenticator off → their own login password
 */
export type ReauthMethod = "totp" | "password";

export type ReauthInput = { password?: string; code?: string };

export type ReauthResult =
  | { ok: true }
  | { ok: false; status: number; message: string; code: string; method: ReauthMethod };

export async function reauthMethodFor(userId: bigint): Promise<ReauthMethod> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
    select: { two_factor_confirmed_at: true, two_factor_secret: true },
  });
  return user && isTwoFactorEnabled(user) ? "totp" : "password";
}

export async function verifySuperAdminReauth(userId: bigint, input: ReauthInput | undefined): Promise<ReauthResult> {
  const user = await prisma.user.findFirst({ where: { id: userId, deleted_at: null, role: "super_admin" } });
  if (!user) {
    return { ok: false, status: 403, message: "Only a super admin can do this", code: "REAUTH_FORBIDDEN", method: "password" };
  }

  if (isTwoFactorEnabled(user)) {
    const code = input?.code?.trim() ?? "";
    if (!code) {
      return {
        ok: false,
        status: 400,
        message: "Enter your authenticator code to confirm",
        code: "REAUTH_CODE_REQUIRED",
        method: "totp",
      };
    }
    const secret = decryptSecret(user.two_factor_secret);
    if (secret && verifyTotpCode(secret, code)) return { ok: true };
    const recovery = await consumeRecoveryCode(user.two_factor_recovery_codes, code);
    if (recovery.ok) {
      await prisma.user.update({
        where: { id: user.id },
        data: { two_factor_recovery_codes: recovery.nextEncrypted },
      });
      return { ok: true };
    }
    return {
      ok: false,
      status: 403,
      message: "Invalid authenticator or recovery code",
      code: "REAUTH_CODE_INVALID",
      method: "totp",
    };
  }

  const password = input?.password ?? "";
  if (!password) {
    return {
      ok: false,
      status: 400,
      message: "Enter your login password to confirm",
      code: "REAUTH_PASSWORD_REQUIRED",
      method: "password",
    };
  }
  if (!user.password || !(await verifyPassword(password, user.password))) {
    return {
      ok: false,
      status: 403,
      message: "Your password is incorrect",
      code: "REAUTH_PASSWORD_INVALID",
      method: "password",
    };
  }
  return { ok: true };
}
