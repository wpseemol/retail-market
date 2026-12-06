import type { ReactNode } from "react";
import { Clock, Mail, MessagesSquare, Phone, Ticket } from "lucide-react";
import type { SupportChannel, SupportChannels } from "@/lib/support";
import { cn } from "@/lib/utils";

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
  const className = cn(
    "flex h-full flex-col gap-2 rounded-2xl border border-border/80 bg-card p-4 text-left shadow-sm transition-colors",
    disabled
      ? "cursor-not-allowed opacity-55"
      : "cursor-pointer hover:border-brand-primary/50 hover:bg-brand-primary/5",
  );
  const body = (
    <>
      <span className="flex size-9 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
        {icon}
      </span>
      <span className="text-sm font-semibold text-foreground">{title}</span>
      <span className="text-xs leading-relaxed text-muted-foreground">{description}</span>
      {detail ? <span className="mt-auto break-all text-xs font-medium text-foreground">{detail}</span> : null}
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

/** The four ways to reach support — the requester picks one. */
export function SupportChannelPicker({
  channels,
  onStart,
}: {
  channels: SupportChannels | null;
  onStart: (channel: SupportChannel) => void;
}) {
  const c = channels?.channels;
  const phoneOrWhatsapp = c?.whatsapp.enabled ? "whatsapp" : c?.phone.enabled ? "phone" : null;

  return (
    <section aria-label="Support channels" className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ChannelCard
          icon={<MessagesSquare className="size-4" />}
          title="Live chat"
          description="Real-time help for quick questions."
          disabled={!c?.live_chat.enabled}
          detail={c && !c.live_chat.enabled ? "Currently unavailable" : null}
          onClick={() => onStart("live_chat")}
        />
        <ChannelCard
          icon={<Ticket className="size-4" />}
          title="Support ticket"
          description="Order disputes, payouts and technical problems."
          disabled={!c?.ticket.enabled}
          detail={c && !c.ticket.enabled ? "Currently unavailable" : null}
          onClick={() => onStart("ticket")}
        />
        <ChannelCard
          icon={<Mail className="size-4" />}
          title="Email support"
          description="Backup option — we answer by email."
          disabled={!c?.email.enabled}
          detail={c?.email.enabled ? c.email.address : c ? "Not offered" : null}
          href={c?.email.address ? `mailto:${c.email.address}?subject=Vendor%20support` : undefined}
        />
        <ChannelCard
          icon={<Phone className="size-4" />}
          title="Phone / WhatsApp"
          description="Direct contact for urgent matters."
          disabled={!phoneOrWhatsapp}
          detail={
            phoneOrWhatsapp === "whatsapp"
              ? `WhatsApp ${c?.whatsapp.number}`
              : phoneOrWhatsapp === "phone"
                ? c?.phone.number
                : c
                  ? "Not offered"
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
      </div>
      {channels?.hours_text || channels?.response_time_text ? (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <Clock className="size-3.5" aria-hidden />
          {channels.hours_text ? <span>{channels.hours_text}</span> : null}
          {channels.response_time_text ? <span>{channels.response_time_text}</span> : null}
        </p>
      ) : null}
    </section>
  );
}
