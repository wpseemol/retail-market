import { useEffect, useId, useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock, Mail, MessagesSquare, Phone, Ticket } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiFetch } from "@/lib/api";
import type { SupportSettingsForm, SupportSettingsResponse } from "@/lib/support";
import { supportSettingsFormSchema, type SupportSettingsFormValues } from "@/lib/validators/support";
import { FormStatusMessage, PageHeader, StickyFormActions } from "@/components/dashboard/page-shell";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

const ENDPOINT = "/api/dashboard/support/settings";

function toFormValues(f: SupportSettingsForm): SupportSettingsFormValues {
  return {
    live_chat_enabled: f.live_chat_enabled,
    ticket_enabled: f.ticket_enabled,
    email_enabled: f.email_enabled,
    support_email: f.support_email ?? "",
    phone_enabled: f.phone_enabled,
    support_phone: f.support_phone ?? "",
    whatsapp_enabled: f.whatsapp_enabled,
    whatsapp_number: f.whatsapp_number ?? "",
    hours_text: f.hours_text ?? "",
    response_time_text: f.response_time_text ?? "",
  };
}

type ToggleName = "live_chat_enabled" | "ticket_enabled" | "email_enabled" | "phone_enabled" | "whatsapp_enabled";

function ChannelCard({
  icon,
  title,
  description,
  toggle,
  form,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  toggle: ToggleName;
  form: ReturnType<typeof useForm<SupportSettingsFormValues>>;
  children?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
      <FormField
        control={form.control}
        name={toggle}
        render={({ field }) => (
          <FormItem className="flex items-start justify-between gap-3 space-y-0">
            <div className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
                {icon}
              </span>
              <div>
                <FormLabel>{title}</FormLabel>
                <FormDescription>{description}</FormDescription>
              </div>
            </div>
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={`${title} enabled`} />
            </FormControl>
          </FormItem>
        )}
      />
      {children ? <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div> : null}
    </section>
  );
}

function TextField({
  form,
  name,
  label,
  placeholder,
  description,
  type = "text",
}: {
  form: ReturnType<typeof useForm<SupportSettingsFormValues>>;
  name: FieldPath<SupportSettingsFormValues>;
  label: string;
  placeholder?: string;
  description?: string;
  type?: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type={type}
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              onChange={field.onChange}
              value={typeof field.value === "string" ? field.value : ""}
              placeholder={placeholder}
            />
          </FormControl>
          {description ? <FormDescription>{description}</FormDescription> : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Which support channels customers and vendors can choose, and where email / phone / WhatsApp point. */
export default function SupportSettingsPage() {
  const formId = useId();
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const form = useForm<SupportSettingsFormValues>({
    resolver: zodResolver(supportSettingsFormSchema),
    defaultValues: toFormValues({
      live_chat_enabled: true,
      ticket_enabled: true,
      email_enabled: true,
      support_email: null,
      phone_enabled: false,
      support_phone: null,
      whatsapp_enabled: false,
      whatsapp_number: null,
      hours_text: null,
      response_time_text: null,
    }),
  });

  useEffect(() => {
    let cancelled = false;
    apiFetch<SupportSettingsResponse>(ENDPOINT, { method: "GET" })
      .then((data) => {
        if (cancelled) return;
        form.reset(toFormValues(data.settings.form));
        setLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof ApiError ? err.message : "Could not load support settings");
      });
    return () => {
      cancelled = true;
    };
  }, [form]);

  async function onSubmit(values: SupportSettingsFormValues) {
    try {
      const data = await apiFetch<SupportSettingsResponse & { message: string }>(ENDPOINT, {
        method: "PATCH",
        body: {
          ...values,
          support_email: values.support_email || null,
          support_phone: values.support_phone || null,
          whatsapp_number: values.whatsapp_number || null,
          hours_text: values.hours_text || null,
          response_time_text: values.response_time_text || null,
        },
      });
      form.reset(toFormValues(data.settings.form));
      toast.success(data.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save support settings");
    }
  }

  const { isSubmitting, isDirty } = form.formState;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <PageHeader
        title="Support channels"
        description="Choose which ways customers and vendors can reach support. Disabled channels are hidden on the storefront and in the vendor dashboard."
      />

      {loadError ? (
        <p className="text-sm text-destructive" role="alert">
          {loadError}
        </p>
      ) : !loaded ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : (
        <>
          <Form {...form}>
            <form id={formId} onSubmit={form.handleSubmit((v) => void onSubmit(v))} className="flex flex-col gap-4" noValidate>
              <ChannelCard
                icon={<MessagesSquare className="size-4" />}
                title="Live chat"
                description="Real-time help for quick questions. Agents reply from the support inbox (messages refresh every few seconds)."
                toggle="live_chat_enabled"
                form={form}
              />
              <ChannelCard
                icon={<Ticket className="size-4" />}
                title="Support tickets"
                description="Structured cases for order issues, disputes and technical problems, with tiered escalation."
                toggle="ticket_enabled"
                form={form}
              />
              <ChannelCard
                icon={<Mail className="size-4" />}
                title="Email support"
                description="Backup option — shows a mailto link."
                toggle="email_enabled"
                form={form}
              >
                <TextField form={form} name="support_email" label="Support email" type="email" placeholder="support@example.com" />
              </ChannelCard>
              <ChannelCard
                icon={<Phone className="size-4" />}
                title="Phone support"
                description="Optional direct line shown as a tap-to-call link."
                toggle="phone_enabled"
                form={form}
              >
                <TextField form={form} name="support_phone" label="Support phone" placeholder="+8801700000000" />
              </ChannelCard>
              <ChannelCard
                icon={<Phone className="size-4" />}
                title="WhatsApp support"
                description="Optional — opens a WhatsApp chat with this number."
                toggle="whatsapp_enabled"
                form={form}
              >
                <TextField
                  form={form}
                  name="whatsapp_number"
                  label="WhatsApp number"
                  placeholder="+8801700000000"
                  description="Include the country code."
                />
              </ChannelCard>

              <section className="rounded-2xl border border-border/80 bg-card p-4 shadow-sm sm:p-5">
                <div className="mb-4 flex items-center gap-2 text-sm font-medium text-foreground">
                  <Clock className="size-4 text-brand-primary" /> Availability text
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField form={form} name="hours_text" label="Support hours" placeholder="Sat–Thu, 10am–8pm (BST)" />
                  <TextField form={form} name="response_time_text" label="Typical response time" placeholder="We usually reply within 24 hours" />
                </div>
              </section>
            </form>
          </Form>

          <StickyFormActions
            message={
              <FormStatusMessage
                error={null}
                success={null}
                idle={isDirty ? "Unsaved support changes." : "Changes apply to the storefront and dashboard right away."}
              />
            }
          >
            <Button type="submit" form={formId} disabled={isSubmitting || !isDirty}>
              {isSubmitting ? "Saving…" : "Save support channels"}
            </Button>
          </StickyFormActions>
        </>
      )}
    </div>
  );
}
