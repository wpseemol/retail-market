import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MessagesSquare, Ticket } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api";
import {
  SUPPORT_CATEGORY_LABEL,
  SUPPORT_MESSAGE_MAX,
  SUPPORT_PRIORITIES,
  SUPPORT_PRIORITY_META,
  VENDOR_SUPPORT_CATEGORIES,
  type SupportChannel,
  type SupportTicket,
} from "@/lib/support";
import { supportRequestFormSchema, type SupportRequestFormValues } from "@/lib/validators/support";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function NewSupportDialog({
  channel,
  onOpenChange,
  onCreated,
}: {
  /** `null` = closed. */
  channel: SupportChannel | null;
  onOpenChange: (open: boolean) => void;
  onCreated: (ticket: SupportTicket, existing: boolean) => void;
}) {
  const form = useForm<SupportRequestFormValues>({
    resolver: zodResolver(supportRequestFormSchema),
    defaultValues: {
      channel: "ticket",
      category: "order_issue",
      priority: "normal",
      subject: "",
      order_number: "",
      message: "",
    },
  });

  useEffect(() => {
    if (channel) {
      form.reset({
        channel,
        category: "order_issue",
        priority: "normal",
        subject: "",
        order_number: "",
        message: "",
      });
    }
  }, [channel, form]);

  const submitting = form.formState.isSubmitting;
  const isChat = channel === "live_chat";
  const length = form.watch("message").length;

  async function onSubmit(values: SupportRequestFormValues) {
    try {
      const data = await apiFetch<{ ticket: SupportTicket; existing: boolean }>("/api/support/tickets", {
        method: "POST",
        body: {
          channel: values.channel,
          category: values.category,
          priority: values.priority,
          subject: values.subject || undefined,
          order_number: values.order_number || undefined,
          message: values.message,
        },
      });
      onCreated(data.ticket, data.existing);
    } catch (err) {
      form.setError("root", { message: err instanceof ApiError ? err.message : "Could not send your request" });
    }
  }

  return (
    <Dialog open={channel !== null} onOpenChange={(open) => !submitting && onOpenChange(open)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isChat ? (
              <MessagesSquare className="size-4 text-brand-primary" />
            ) : (
              <Ticket className="size-4 text-brand-primary" />
            )}
            {isChat ? "Start a live chat" : "Raise a support ticket"}
          </DialogTitle>
          <DialogDescription>
            {isChat
              ? "Quick questions — a support agent replies here as soon as one is free."
              : "For order disputes, payouts or technical problems. We reply inside the ticket."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Topic</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {VENDOR_SUPPORT_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {SUPPORT_CATEGORY_LABEL[c]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {!isChat ? (
                <FormField
                  control={form.control}
                  name="priority"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Priority</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {SUPPORT_PRIORITIES.map((p) => (
                            <SelectItem key={p} value={p}>
                              {SUPPORT_PRIORITY_META[p].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
            </div>

            {!isChat ? (
              <FormField
                control={form.control}
                name="subject"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Subject</FormLabel>
                    <FormControl>
                      <Input {...field} maxLength={150} placeholder="Short summary of the problem" />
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
                  <FormLabel>Order number (optional)</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={40} placeholder="NIY-…" autoComplete="off" />
                  </FormControl>
                  <FormDescription>Link an order that contains your store&apos;s products.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{isChat ? "Your question" : "Describe the problem"}</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={5} maxLength={SUPPORT_MESSAGE_MAX} className="resize-none" />
                  </FormControl>
                  <FormDescription className="tabular-nums">
                    {length}/{SUPPORT_MESSAGE_MAX}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {form.formState.errors.root?.message ? (
              <p role="alert" className="text-sm text-destructive">
                {form.formState.errors.root.message}
              </p>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="gap-1.5">
                {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
                {isChat ? "Start chat" : "Submit ticket"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
