import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, ShieldCheck } from "lucide-react";
import { ApiError, apiFetch, type ManagedUser } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { verifyUserFormSchema, type VerifyUserFormValues } from "@/lib/validators/userAdmin";
import { reauthBody, ReauthField, useReauthMethod } from "@/components/users/ReauthField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";

/** Super admin only: mark a user's email and/or phone verified without sending a code. */
export function VerifyUserDialog({
  open,
  onOpenChange,
  user,
  onVerified,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: ManagedUser;
  onVerified: (user: ManagedUser, message: string) => void;
}) {
  const token = useAuthStore((s) => s.token);
  const method = useReauthMethod(open);
  const form = useForm<VerifyUserFormValues>({
    resolver: zodResolver(verifyUserFormSchema),
    defaultValues: { email: false, phone: false, confirm: "" },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        email: !user.email_verified_at,
        phone: Boolean(user.phone) && !user.phone_verified_at,
        confirm: "",
      });
    }
  }, [open, user, form]);

  const submitting = form.formState.isSubmitting;

  async function onSubmit(values: VerifyUserFormValues) {
    try {
      const data = await apiFetch<{ message: string; user: ManagedUser }>(
        `/api/dashboard/users/${user.id}/verify`,
        {
          method: "POST",
          token,
          body: {
            email: values.email || undefined,
            phone: values.phone || undefined,
            reauth: reauthBody(method, values.confirm),
          },
        },
      );
      onVerified(data.user, data.message);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Could not verify";
      if (err instanceof ApiError && err.code?.startsWith("REAUTH_")) {
        form.setError("confirm", { message });
      } else {
        form.setError("root", { message });
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-brand-primary" />
            Verify without OTP
          </DialogTitle>
          <DialogDescription>
            Mark {user.email} as verified directly. No email or SMS code is sent to the user.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>Email</FormLabel>
                    <FormDescription>
                      {user.email}
                      {user.email_verified_at ? " · already verified" : ""}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={Boolean(user.email_verified_at)}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>Phone</FormLabel>
                    <FormDescription>
                      {user.phone ? user.phone : "No phone number on this account"}
                      {user.phone && user.phone_verified_at ? " · already verified" : ""}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={!user.phone || Boolean(user.phone_verified_at)}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            {form.formState.errors.email ? (
              <p className="m-0 text-sm text-destructive" role="alert">
                {form.formState.errors.email.message}
              </p>
            ) : null}

            <ReauthField method={method} />

            {form.formState.errors.root ? (
              <p className="m-0 text-sm text-destructive" role="alert">
                {form.formState.errors.root.message}
              </p>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {submitting ? "Verifying…" : "Mark as verified"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
