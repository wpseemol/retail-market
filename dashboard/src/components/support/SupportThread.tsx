import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Lock, SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiFetch } from "@/lib/api";
import {
    formatSupportTime,
    SUPPORT_MESSAGE_MAX,
    type SupportMessage,
} from "@/lib/support";
import {
    supportReplyFormSchema,
    type SupportReplyFormValues,
} from "@/lib/validators/support";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormMessage,
} from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

/** Messages: requester on one side, support on the other, system events centred. */
export function SupportMessageList({
    messages,
    perspective,
}: {
    messages: SupportMessage[];
    /** `requester` = vendor viewing own ticket, `staff` = inbox. */
    perspective: "requester" | "staff";
}) {
    const bottomRef = useRef<HTMLDivElement>(null);
    const lastCount = useRef(0);

    useEffect(() => {
        if (messages.length !== lastCount.current) {
            bottomRef.current?.scrollIntoView({
                behavior: lastCount.current === 0 ? "auto" : "smooth",
                block: "end",
            });
            lastCount.current = messages.length;
        }
    }, [messages.length]);

    return (
        <ol
            className="m-0 flex list-none flex-col gap-3 p-0"
            aria-live="polite"
        >
            {messages.map((m) => {
                if (m.from === "system") {
                    return (
                        <li
                            key={m.id}
                            className="flex flex-col items-center gap-0.5 py-1 text-center"
                        >
                            <span
                                className={cn(
                                    "rounded-full px-3 py-1 text-xs",
                                    m.internal
                                        ? "border border-dashed border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
                                        : "bg-muted text-muted-foreground",
                                )}
                            >
                                {m.internal ? (
                                    <Lock
                                        className="mr-1 inline size-3"
                                        aria-hidden
                                    />
                                ) : null}
                                {m.body}
                            </span>
                            <span className="text-[11px] text-muted-foreground/80">
                                {formatSupportTime(m.created_at)}
                            </span>
                        </li>
                    );
                }
                const mine =
                    perspective === "requester"
                        ? m.from === "requester"
                        : m.from === "support";
                return (
                    <li
                        key={m.id}
                        className={cn(
                            "flex flex-col gap-1",
                            mine ? "items-end" : "items-start",
                        )}
                    >
                        <div
                            className={cn(
                                "max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm",
                                m.internal
                                    ? "border border-dashed border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
                                    : mine
                                      ? "rounded-br-sm bg-brand-primary text-white"
                                      : "rounded-bl-sm border border-border bg-card text-foreground",
                            )}
                        >
                            {m.internal ? (
                                <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide opacity-80">
                                    <Lock className="size-3" aria-hidden />{" "}
                                    Internal note
                                </span>
                            ) : null}
                            {m.body}
                        </div>
                        <span className="px-1 text-[11px] text-muted-foreground">
                            {m.author_name}
                            {perspective === "staff" && m.author_role
                                ? ` · ${m.author_role.replace("_", " ")}`
                                : ""}{" "}
                            · {formatSupportTime(m.created_at)}
                        </span>
                    </li>
                );
            })}
            <div ref={bottomRef} />
        </ol>
    );
}

export function SupportComposer({
    postPath,
    allowInternal = false,
    disabled = false,
    disabledReason,
    onSent,
}: {
    postPath: string;
    /** Staff only: show the internal-note switch. */
    allowInternal?: boolean;
    disabled?: boolean;
    disabledReason?: string;
    onSent: (message: SupportMessage) => void;
}) {
    const form = useForm<SupportReplyFormValues>({
        resolver: zodResolver(supportReplyFormSchema),
        defaultValues: { body: "" },
    });
    const [internal, setInternal] = useState(false);
    const submitting = form.formState.isSubmitting;
    const length = form.watch("body").length;

    async function onSubmit(values: SupportReplyFormValues) {
        try {
            const data = await apiFetch<{ message: SupportMessage }>(postPath, {
                method: "POST",
                body: allowInternal
                    ? { body: values.body, internal }
                    : { body: values.body },
            });
            onSent(data.message);
            form.reset({ body: "" });
        } catch (err) {
            toast.error(
                err instanceof ApiError
                    ? err.message
                    : "Could not send the message",
            );
        }
    }

    if (disabled) {
        return (
            <p className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-3 text-center text-sm text-muted-foreground">
                {disabledReason ?? "You can't reply to this conversation."}
            </p>
        );
    }

    return (
        <Form {...form}>
            <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="flex flex-col gap-2"
                noValidate
            >
                <FormField
                    control={form.control}
                    name="body"
                    render={({ field }) => (
                        <FormItem>
                            <FormControl>
                                <Textarea
                                    {...field}
                                    rows={3}
                                    maxLength={SUPPORT_MESSAGE_MAX}
                                    placeholder={
                                        internal
                                            ? "Write a note only staff can see…"
                                            : "Write your message…"
                                    }
                                    aria-label="Message"
                                    className={cn(
                                        "resize-none",
                                        internal &&
                                            "border-amber-300 bg-amber-50/60 dark:bg-amber-500/5",
                                    )}
                                    onKeyDown={(event) => {
                                        if (
                                            event.key === "Enter" &&
                                            (event.metaKey || event.ctrlKey)
                                        ) {
                                            event.preventDefault();
                                            void form.handleSubmit(onSubmit)();
                                        }
                                    }}
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                            {length}/{SUPPORT_MESSAGE_MAX}
                        </span>
                        {allowInternal ? (
                            <label className="flex cursor-pointer items-center gap-2">
                                <Switch
                                    checked={internal}
                                    onCheckedChange={setInternal}
                                    aria-label="Internal note"
                                />
                                <Lock className="size-3" aria-hidden /> Internal
                                note (staff only)
                            </label>
                        ) : (
                            <span className="hidden sm:inline">
                                Ctrl + Enter to send
                            </span>
                        )}
                    </div>
                    <Button
                        type="submit"
                        size="sm"
                        disabled={submitting}
                        className="gap-1.5"
                    >
                        {submitting ? (
                            <Loader2 className="size-4 animate-spin" />
                        ) : (
                            <SendHorizontal className="size-4" />
                        )}
                        {internal ? "Add note" : "Send"}
                    </Button>
                </div>
            </form>
        </Form>
    );
}
