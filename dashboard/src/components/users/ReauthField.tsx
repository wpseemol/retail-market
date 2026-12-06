import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import { ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export type ReauthMethod = "totp" | "password";

/** Which proof the signed-in super admin owes: authenticator code (2FA on) or login password. */
export function useReauthMethod(active: boolean) {
  const token = useAuthStore((s) => s.token);
  const [method, setMethod] = useState<ReauthMethod>("password");

  useEffect(() => {
    if (!active || !token) return;
    let cancelled = false;
    void apiFetch<{ method: ReauthMethod }>("/api/dashboard/users/reauth-method", { token })
      .then((data) => {
        if (!cancelled) setMethod(data.method);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active, token]);

  return method;
}

/** Request body fragment the API expects for the chosen method. */
export function reauthBody(method: ReauthMethod, value: string) {
  return method === "totp" ? { code: value.trim() } : { password: value };
}

/** Form field named `confirm`; place it inside a shadcn `<Form>` whose values include `confirm: string`. */
export function ReauthField({ method }: { method: ReauthMethod }) {
  const form = useFormContext<{ confirm: string }>();
  const totp = method === "totp";

  return (
    <FormField
      control={form.control}
      name="confirm"
      render={({ field }) => (
        <FormItem className="rounded-xl border border-brand-primary/20 bg-brand-tint/30 p-3">
          <FormLabel className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-brand-primary" />
            {totp ? "Your authenticator code" : "Your login password"}
          </FormLabel>
          <FormControl>
            <Input
              {...field}
              type={totp ? "text" : "password"}
              inputMode={totp ? "numeric" : undefined}
              autoComplete={totp ? "one-time-code" : "current-password"}
              placeholder={totp ? "6-digit code or recovery code" : "Enter your password"}
            />
          </FormControl>
          <FormDescription>
            {totp
              ? "Two-factor is on for your account, so confirm with the current code from your authenticator app."
              : "Two-factor is off for your account, so confirm with your own login password."}
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
