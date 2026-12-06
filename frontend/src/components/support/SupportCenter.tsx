"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Clock, LifeBuoy, Loader2, Mail, MessagesSquare, Phone, RefreshCw, Ticket } from "lucide-react";
import { useI18n } from "@/components/providers/LocaleProvider";
import { ApiError, apiFetch } from "@/lib/api";
import { format } from "@/i18n/config";
import {
  formatSupportTime,
  type SupportChannel,
  type SupportChannels,
  type SupportListResponse,
  type SupportStatus,
} from "@/lib/support";
import SupportRequestDialog from "./SupportRequestDialog";
import { STATUS_STYLES } from "./supportStyles";

type Tab = "active" | "resolved" | "closed" | "all";

function ChannelCard({
  icon,
  title,
  description,
  detail,
  href,
  onClick,
  disabled,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  detail?: string | null;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const className = `flex h-full w-full flex-col gap-2 rounded-xl border border-border-default bg-bg-base p-4 text-left transition-colors ${
    disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer hover:border-brand-primary/60 hover:bg-brand-tint/40"
  }`;
  const body = (
    <>
      <span className="flex size-9 items-center justify-center rounded-lg bg-brand-primary/10 text-brand-primary">{icon}</span>
      <span className="text-sm font-semibold text-text-primary">{title}</span>
      <span className="text-xs leading-relaxed text-text-secondary">{description}</span>
      {detail ? <span className="mt-auto break-all text-xs font-medium text-text-primary">{detail}</span> : null}
    </>
  );
  if (href && !disabled) {
    return (
      <a href={href} className={className} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
        {body}
      </a>
    );
  }
  return (
    <button type="button" className={className} disabled={disabled} onClick={onClick}>
      {body}
    </button>
  );
}

/** Account → Help & support: pick a channel, then follow your conversations. */
export default function SupportCenter() {
  const { t, locale } = useI18n();
  const copy = t.support;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("active");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<SupportListResponse | null>(null);
  const [channels, setChannels] = useState<SupportChannels | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogChannel, setDialogChannel] = useState<SupportChannel | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const loadFailed = copy.list.loadFailed;

  useEffect(() => {
    let cancelled = false;
    apiFetch<SupportListResponse>(`/api/support/tickets?status=${tab}&page=${page}&limit=10`)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : loadFailed);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadFailed, page, reloadKey, tab]);

  useEffect(() => {
    apiFetch<SupportChannels>("/api/support/channels")
      .then(setChannels)
      .catch(() => setChannels(null));
  }, []);

  // Light refresh so a new reply shows without a reload (the API has no websockets).
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) setReloadKey((k) => k + 1);
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const c = channels?.channels;
  const phoneOrWhatsapp = c?.whatsapp.enabled ? "whatsapp" : c?.phone.enabled ? "phone" : null;
  const tabs: { key: Tab; label: string }[] = [
    { key: "active", label: copy.list.tabActive },
    { key: "resolved", label: copy.list.tabResolved },
    { key: "closed", label: copy.list.tabClosed },
    { key: "all", label: copy.list.tabAll },
  ];

  return (
    <main className="min-w-0 flex-1">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="rounded-2xl border border-border-default bg-bg-surface p-6 shadow-sm sm:p-8"
      >
        <h1 className="relative inline-block pb-2 text-xl font-semibold text-text-primary sm:text-2xl">
          {copy.title}
          <span className="absolute bottom-0 left-0 h-0.5 w-7 bg-brand-primary" />
        </h1>
        <p className="mt-3 text-sm text-text-secondary">{copy.subtitle}</p>

        <section aria-label={copy.channelsLabel} className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ChannelCard
            icon={<MessagesSquare className="size-4" aria-hidden="true" />}
            title={copy.channels.liveChat.title}
            description={copy.channels.liveChat.description}
            disabled={!c?.live_chat.enabled}
            detail={c && !c.live_chat.enabled ? copy.channels.unavailable : null}
            onClick={() => setDialogChannel("live_chat")}
          />
          <ChannelCard
            icon={<Ticket className="size-4" aria-hidden="true" />}
            title={copy.channels.ticket.title}
            description={copy.channels.ticket.description}
            disabled={!c?.ticket.enabled}
            detail={c && !c.ticket.enabled ? copy.channels.unavailable : null}
            onClick={() => setDialogChannel("ticket")}
          />
          <ChannelCard
            icon={<Mail className="size-4" aria-hidden="true" />}
            title={copy.channels.email.title}
            description={copy.channels.email.description}
            disabled={!c?.email.enabled}
            detail={c?.email.enabled ? c.email.address : c ? copy.channels.notOffered : null}
            href={c?.email.address ? `mailto:${c.email.address}` : undefined}
          />
          <ChannelCard
            icon={<Phone className="size-4" aria-hidden="true" />}
            title={copy.channels.phone.title}
            description={copy.channels.phone.description}
            disabled={!phoneOrWhatsapp}
            detail={
              phoneOrWhatsapp === "whatsapp"
                ? format(copy.channels.whatsappPrefix, { number: c?.whatsapp.number ?? "" })
                : phoneOrWhatsapp === "phone"
                  ? c?.phone.number
                  : c
                    ? copy.channels.notOffered
                    : null
            }
            href={
              phoneOrWhatsapp === "whatsapp"
                ? (c?.whatsapp.url ?? undefined)
                : phoneOrWhatsapp === "phone" && c?.phone.number
                  ? `tel:${c.phone.number.replace(/\s/g, "")}`
                  : undefined
            }
          />
        </section>
        {channels?.hours_text || channels?.response_time_text ? (
          <p className="m-0 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
            <Clock className="size-3.5" aria-hidden="true" />
            {channels.hours_text ? <span>{channels.hours_text}</span> : null}
            {channels.response_time_text ? <span>{channels.response_time_text}</span> : null}
          </p>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={copy.list.filterLabel}
            className="inline-flex rounded-lg border border-border-default bg-bg-subtle/60 p-0.5"
          >
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                onClick={() => {
                  setLoading(true);
                  setTab(item.key);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === item.key ? "bg-bg-surface text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {item.label}
                {data ? <span className="ml-1.5 opacity-70">{data.counts[item.key]}</span> : null}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-brand-primary disabled:opacity-60"
          >
            {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
            {copy.list.refresh}
          </button>
        </div>

        {loading && !data ? (
          <div className="mt-4 flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-bg-subtle" />
            ))}
          </div>
        ) : error ? (
          <p className="mt-4 text-sm text-error" role="alert">
            {error}
          </p>
        ) : data && data.tickets.length > 0 ? (
          <ul className="mt-4 flex list-none flex-col gap-3 p-0">
            {data.tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  href={`/account/support/${ticket.id}`}
                  className="flex flex-col gap-1.5 rounded-xl border border-border-default bg-bg-base p-4 transition-colors hover:border-brand-primary/50"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-[15px] text-text-primary">
                      {ticket.unread ? (
                        <span className="size-2 shrink-0 rounded-full bg-brand-primary" title={copy.list.unread} aria-label={copy.list.unread} />
                      ) : null}
                      <span className={`truncate ${ticket.unread ? "font-semibold" : "font-medium"}`}>{ticket.subject}</span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[ticket.status as SupportStatus] ?? "bg-bg-subtle text-text-secondary"}`}
                    >
                      {copy.status[ticket.status]}
                    </span>
                  </div>
                  {ticket.preview ? <p className="m-0 line-clamp-1 text-[13px] text-text-secondary">{ticket.preview}</p> : null}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                    <span className="font-mono">{ticket.ticket_number}</span>
                    <span>{copy.channelName[ticket.channel]}</span>
                    {ticket.agent_name ? <span>{format(copy.list.agent, { name: ticket.agent_name })}</span> : null}
                    {ticket.order ? <span>{format(copy.list.order, { number: ticket.order.order_number })}</span> : null}
                    <span className="ml-auto">{formatSupportTime(ticket.last_message_at, locale)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-border-default bg-bg-subtle/40 px-5 py-10 text-center">
            <LifeBuoy className="mx-auto size-7 text-text-secondary" aria-hidden="true" />
            <p className="m-0 mt-2 text-sm font-medium text-text-primary">{copy.list.empty}</p>
            <p className="m-0 mt-1 text-sm text-text-secondary">{copy.list.emptyHint}</p>
          </div>
        )}

        {data && data.pagination.total_pages > 1 ? (
          <div className="mt-6 flex items-center justify-between text-sm">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => p - 1);
              }}
              className="h-9 cursor-pointer rounded-md border border-border-default px-4 font-medium text-text-primary disabled:opacity-50"
            >
              {copy.list.previous}
            </button>
            <span className="text-text-secondary">
              {format(copy.list.page, { page: data.pagination.page, total: data.pagination.total_pages })}
            </span>
            <button
              type="button"
              disabled={page >= data.pagination.total_pages || loading}
              onClick={() => {
                setLoading(true);
                setPage((p) => p + 1);
              }}
              className="h-9 cursor-pointer rounded-md border border-border-default px-4 font-medium text-text-primary disabled:opacity-50"
            >
              {copy.list.next}
            </button>
          </div>
        ) : null}
      </motion.section>

      <SupportRequestDialog
        channel={dialogChannel}
        onOpenChange={(open) => !open && setDialogChannel(null)}
        onCreated={(ticket) => {
          setDialogChannel(null);
          router.push(`/account/support/${ticket.id}`);
        }}
      />
    </main>
  );
}
