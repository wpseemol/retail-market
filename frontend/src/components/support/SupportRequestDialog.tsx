"use client";

import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ApiError, apiFetch } from "@/lib/api";
import { format } from "@/i18n/config";
import {
  CUSTOMER_SUPPORT_CATEGORIES,
  SUPPORT_MESSAGE_MAX,
  SUPPORT_SUBJECT_MAX,
  type SupportChannel,
  type SupportTicket,
} from "@/lib/support";
import { createSupportRequestSchema, type SupportRequestValues } from "@/lib/validators/support";
import { INPUT_CLASS, PRIMARY_BUTTON, SECONDARY_BUTTON, TEXTAREA_CLASS } from "./supportStyles";

const EMPTY: Omit<SupportRequestValues, "channel"> = {
  category: "order_issue",
  subject: "",
  order_number: "",
  message: "",
};

/** Opens a live chat or a ticket. `channel = null` keeps the dialog closed. */
export default function SupportRequestDialog({
  channel,
  onOpenChange,
  onCreated,
}: {
  channel: SupportChannel | null;
  onOpenChange: (open: boolean) => void;
  onCreated: (ticket: SupportTicket, existing: boolean) => void;
}) {
  const { t } = useI18n();
  const copy = t.support.form;
  const schema = useMemo(() => createSupportRequestSchema(t.support.validation), [t]);
  const form = useForm<SupportRequestValues>({
    resolver: zodResolver(schema),
    defaultValues: { channel: "ticket", ...EMPTY },
  });

  useEffect(() => {
    if (channel) form.reset({ channel, ...EMPTY });
  }, [channel, form]);

  const submitting = form.formState.isSubmitting;
  const isChat = channel === "live_chat";
  const length = useWatch({ control: form.control, name: "message" })?.length ?? 0;

  async function onSubmit(values: SupportRequestValues) {
    try {
      const data = await apiFetch<{ ticket: SupportTicket; existing: boolean }>("/api/support/tickets", {
        method: "POST",
        body: {
          channel: values.channel,
          category: values.category,
          subject: values.subject || undefined,
          order_number: values.order_number || undefined,
          message: values.message,
        },
      });
      onCreated(data.ticket, data.existing);
    } catch (error) {
      if (error instanceof ApiError && error.errors) {
        for (const [field, messages] of Object.entries(error.errors)) {
          const message = messages?.[0];
          if (message && field in values) form.setError(field as keyof SupportRequestValues, { message });
        }
      }
      form.setError("root", { message: error instanceof ApiError ? error.message : copy.failed });
    }
  }

  return (
    <Dialog open={channel !== null} onOpenChange={(open) => !submitting && onOpenChange(open)}>
      <DialogContent closeLabel={copy.close} className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isChat ? copy.chatTitle : copy.ticketTitle}</DialogTitle>
          <DialogDescription>{isChat ? copy.chatDescription : copy.ticketDescription}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.topic}</FormLabel>
                  <FormControl>
                    <NativeSelect {...field} className={INPUT_CLASS}>
                      {CUSTOMER_SUPPORT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {t.support.categories[c]}
                        </option>
                      ))}
                    </NativeSelect>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {!isChat ? (
              <FormField
                control={form.control}
                name="subject"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{copy.subject}</FormLabel>
                    <FormControl>
                      <input {...field} maxLength={SUPPORT_SUBJECT_MAX} placeholder={copy.subjectPlaceholder} className={INPUT_CLASS} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            <FormField
              control={form.control}
              name="order_number"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{copy.order}</FormLabel>
                  <FormControl>
                    <input {...field} maxLength={40} autoComplete="off" placeholder={copy.orderPlaceholder} className={INPUT_CLASS} />
                  </FormControl>
                  <FormDescription>{copy.orderHint}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{isChat ? copy.chatMessage : copy.ticketMessage}</FormLabel>
                  <FormControl>
                    <textarea {...field} rows={5} maxLength={SUPPORT_MESSAGE_MAX} className={TEXTAREA_CLASS} />
                  </FormControl>
                  <FormDescription className="tabular-nums">{format(copy.count, { count: length })}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {form.formState.errors.root?.message ? (
              <p role="alert" className="m-0 text-sm text-error">
                {form.formState.errors.root.message}
              </p>
            ) : null}

            <DialogFooter>
              <button type="button" disabled={submitting} onClick={() => onOpenChange(false)} className={SECONDARY_BUTTON}>
                {copy.cancel}
              </button>
              <button type="submit" disabled={submitting} className={PRIMARY_BUTTON}>
                {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                {submitting ? copy.sending : isChat ? copy.startChat : copy.submitTicket}
              </button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
