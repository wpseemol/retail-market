/**
 * Local-only toggles for login friction (reCAPTCHA + staff 2FA).
 *
 *   pnpm auth:dev status
 *   pnpm auth:dev captcha off|on
 *   pnpm auth:dev 2fa off|on
 *   pnpm auth:dev all off|on
 *
 * Refuses to run when NODE_ENV=production.
 * Env changes need an API restart; captcha DB changes apply within ~15s.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const envFile = process.env.NODE_ENV === "production" ? ".env.prod" : ".env.dev";
dotenv.config({ path: path.resolve(root, envFile) });
dotenv.config({ path: path.resolve(root, ".env") });

const prisma = new PrismaClient();

const ENV_FILES = [".env.dev", ".env"] as const;
const KEY_CAPTCHA = "DEV_BYPASS_RECAPTCHA";
const KEY_2FA = "DEV_BYPASS_2FA";

function die(message: string): never {
  console.error(message);
  process.exit(1);
}

function usage() {
  console.log(`Usage:
  pnpm auth:dev status
  pnpm auth:dev captcha off|on
  pnpm auth:dev 2fa off|on
  pnpm auth:dev all off|on

Local development only. Production refuses these commands.
After changing 2fa / captcha env flags, restart: pnpm --filter backend-api dev`);
}

function flagOn(raw: string | undefined) {
  const v = (raw ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

function setEnvKey(filePath: string, key: string, value: "true" | "false") {
  const abs = path.resolve(root, filePath);
  let text = "";
  if (fs.existsSync(abs)) {
    text = fs.readFileSync(abs, "utf8");
  } else {
    console.warn(`[skip] ${filePath} not found`);
    return;
  }

  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(text)) {
    text = text.replace(re, line);
  } else {
    const trimmed = text.replace(/\s*$/, "");
    text = `${trimmed}\n\n# Local login bypass (never set in production)\n${line}\n`;
  }
  fs.writeFileSync(abs, text, "utf8");
  console.log(`  updated ${filePath} → ${line}`);
}

function setBypassEnv(key: typeof KEY_CAPTCHA | typeof KEY_2FA, on: boolean) {
  const value = on ? "true" : "false";
  for (const file of ENV_FILES) {
    setEnvKey(file, key, value);
  }
}

async function captchaDb(enabled: boolean) {
  const row = await prisma.recaptchaSettings.upsert({
    where: { id: 1 },
    create: { id: 1, is_enabled: enabled },
    update: { is_enabled: enabled },
  });
  if (enabled && (!row.site_key?.trim() || !row.secret_key_enc)) {
    console.warn(
      "  note: reCAPTCHA keys are missing — UI stays off until you save keys in Dashboard → Settings → reCAPTCHA",
    );
  }
  console.log(`  DB recaptcha_settings.is_enabled = ${enabled}`);
}

async function printStatus() {
  const row = await prisma.recaptchaSettings.findUnique({ where: { id: 1 } });
  const bypassCaptcha = flagOn(process.env.DEV_BYPASS_RECAPTCHA);
  const bypass2fa = flagOn(process.env.DEV_BYPASS_2FA);
  console.log("Dev auth status (non-production only):");
  console.log(`  NODE_ENV                = ${process.env.NODE_ENV ?? "development"}`);
  console.log(`  DEV_BYPASS_RECAPTCHA    = ${bypassCaptcha ? "ON (skip captcha)" : "off"}`);
  console.log(`  DEV_BYPASS_2FA          = ${bypass2fa ? "ON (skip 2FA login)" : "off"}`);
  console.log(
    `  DB reCAPTCHA enabled    = ${row?.is_enabled ? "yes" : "no"}${
      row?.site_key ? ` (site_key set, ${row.version})` : " (no site_key)"
    }`,
  );
  console.log(
    `  Effective captcha       = ${
      bypassCaptcha || !row?.is_enabled ? "SKIPPED" : "REQUIRED"
    }`,
  );
  console.log(
    `  Effective staff 2FA     = ${bypass2fa ? "SKIPPED on login" : "honored if user enrolled"}`,
  );
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    die("auth:dev refuses to run when NODE_ENV=production");
  }

  const [cmd, arg] = process.argv.slice(2);
  if (!cmd || cmd === "help" || cmd === "-h" || cmd === "--help") {
    usage();
    return;
  }

  if (cmd === "status") {
    await printStatus();
    return;
  }

  const onOff = (arg ?? "").toLowerCase();
  if (onOff !== "on" && onOff !== "off") {
    usage();
    die(`Expected on|off after "${cmd}"`);
  }
  const enableFeature = onOff === "on";
  // "captcha off" → bypass ON (skip). "captcha on" → bypass OFF (require).
  const bypass = !enableFeature;

  if (cmd === "captcha") {
    console.log(enableFeature ? "Turning reCAPTCHA back on for login…" : "Stopping reCAPTCHA for local login…");
    setBypassEnv(KEY_CAPTCHA, bypass);
    await captchaDb(enableFeature);
    console.log("Restart the API so DEV_BYPASS_RECAPTCHA is reloaded.");
    return;
  }

  if (cmd === "2fa") {
    console.log(enableFeature ? "Turning staff 2FA login gate back on…" : "Stopping staff 2FA challenge for local login…");
    setBypassEnv(KEY_2FA, bypass);
    console.log("Enrolled authenticator secrets are kept. Restart the API so DEV_BYPASS_2FA is reloaded.");
    return;
  }

  if (cmd === "all") {
    console.log(enableFeature ? "Turning captcha + 2FA back on…" : "Stopping captcha + 2FA for local login…");
    setBypassEnv(KEY_CAPTCHA, bypass);
    setBypassEnv(KEY_2FA, bypass);
    await captchaDb(enableFeature);
    console.log("Restart the API so env flags are reloaded.");
    return;
  }

  usage();
  die(`Unknown command: ${cmd}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
