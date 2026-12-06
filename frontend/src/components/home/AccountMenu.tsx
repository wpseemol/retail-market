"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageCircle, UserRound } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { logoutSession } from "@/lib/logoutSession";
import type { ApiUser } from "@/lib/api";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  AvatarPresetSvg,
  isAvatarPresetId,
} from "@/lib/avatarPresets";
import { authSwitchHref } from "@/lib/authRedirect";
import { format } from "@/i18n/config";
import { useChatUnread, type ChatUnreadState } from "@/hooks/useChatUnread";
import NavCountBadge from "./NavCountBadge";

function initials(first: string, last: string, email: string) {
  const value = `${first.trim()[0] ?? ""}${last.trim()[0] ?? ""}`.toUpperCase();
  return value || email.slice(0, 2).toUpperCase();
}

/** Uploaded photo, built-in preset, or name initials. */
function UserAvatar({
  user,
  sizeClass,
  textClass,
}: {
  user: ApiUser;
  sizeClass: string;
  textClass: string;
}) {
  const mark = initials(user.first_name, user.last_name, user.email);
  const photo = user.avatar?.path?.trim();

  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={user.avatar_id ?? photo}
        src={photo}
        alt=""
        className={`${sizeClass} rounded-full object-cover bg-bg-subtle shrink-0`}
      />
    );
  }

  if (user.avatar_preset && isAvatarPresetId(user.avatar_preset)) {
    return (
      <AvatarPresetSvg
        id={user.avatar_preset}
        className={`${sizeClass} shrink-0 rounded-full`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-full bg-brand-primary text-white ${textClass} font-bold flex items-center justify-center shrink-0`}
      aria-hidden
    >
      {mark}
    </span>
  );
}

const links = [
  { href: "/account", key: "myAccount" },
  { href: "/account/orders", key: "myOrders" },
  { href: "/account/addresses", key: "myAddresses" },
  { href: "/account/messages", key: "myMessages" },
] as const;

/**
 * "You have new messages" note shown when the menu opens: who wrote, a preview and one tap to read it.
 * A single conversation opens directly; several open the Messages list.
 */
function UnreadNotice({ unread, onNavigate }: { unread: ChatUnreadState; onNavigate: () => void }) {
  const { t, locale } = useI18n();
  const copy = t.account.unread;
  if (unread.count <= 0 || unread.chats.length === 0) return null;

  const first = unread.chats[0]!;
  const single = unread.chats.length === 1;
  const storeLabel = first.storeName
    ? (locale === "bn" && first.storeNameBn) || first.storeName
    : null;
  const from = single
    ? storeLabel
      ? format(copy.from, { store: storeLabel })
      : copy.fromSupport
    : format(copy.fromMany, {
        store: storeLabel ?? t.storeChat.supportName,
        others: String(unread.chats.length - 1),
      });

  return (
    <Link
      href={single ? `/account/messages/${first.id}` : "/account/messages"}
      onClick={onNavigate}
      className="mx-2 mb-2 flex items-start gap-2.5 rounded-lg border border-brand-primary/40 bg-brand-tint/50 px-3 py-2.5 text-left transition-colors hover:border-brand-primary"
    >
      <span className="relative mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-primary text-white">
        <MessageCircle className="size-4" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[13px] font-semibold text-text-primary">
          {unread.count === 1 ? copy.one : format(copy.many, { count: String(unread.count) })}
        </span>
        <span className="truncate text-xs text-text-secondary">{from}</span>
        {single && first.preview ? (
          <span className="truncate text-xs italic text-text-secondary">“{first.preview}”</span>
        ) : null}
        <span className="mt-0.5 text-xs font-semibold text-brand-primary">
          {single ? copy.open : copy.openAll} →
        </span>
      </span>
    </Link>
  );
}

function CountPill({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-brand-primary px-1.5 text-[11px] font-bold leading-5 text-white tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}

type AccountMenuProps = {
  onNavigate?: () => void;
  variant?: "desktop" | "mobile";
};

export default function AccountMenu({
  onNavigate,
  variant = "desktop",
}: AccountMenuProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const hydrated = useAppSelector((state) => state.auth.hydrated);
  const [open, setOpen] = useState(false);
  const unread = useChatUnread(Boolean(user));
  const rootRef = useRef<HTMLDivElement>(null);
  // Keep product/shop URL so login returns here (not a bare /login → /account bounce).
  const loginHref = authSwitchHref("/login", pathname);
  const registerHref = authSwitchHref("/register", pathname);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  if (!hydrated) {
    return (
      <div className="h-9 w-24 rounded bg-bg-subtle animate-pulse" aria-hidden />
    );
  }

  if (!user) {
    if (variant === "mobile") {
      return (
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            href={loginHref}
            onClick={onNavigate}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-brand-primary bg-transparent px-3 text-[13px] font-semibold text-brand-primary active:scale-[0.98]"
          >
            <UserRound className="size-4 shrink-0" aria-hidden />
            {t.account.login}
          </Link>
          <Link
            href={registerHref}
            onClick={onNavigate}
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-3 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(0,178,7,0.28)] active:scale-[0.98]"
          >
            {t.account.signUp}
          </Link>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2">
        <Link
          href={loginHref}
          className="text-text-primary hover:text-brand-primary text-[13px] font-semibold px-2 py-2 transition-colors whitespace-nowrap"
        >
          {t.account.login}
        </Link>
        <Link
          href={registerHref}
          className="bg-brand-primary hover:bg-brand-hover text-white text-[13px] font-semibold px-4 py-2 rounded transition-colors whitespace-nowrap"
        >
          {t.account.signUp}
        </Link>
      </div>
    );
  }

  const name = `${user.first_name} ${user.last_name}`.trim() || t.account.account;
  const firstName = user.first_name?.trim() || t.account.account;

  if (variant === "mobile") {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-border-default bg-bg-subtle/60 px-3.5 py-3">
          <UserAvatar user={user} sizeClass="size-11" textClass="text-sm" />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-text-primary">
              {name}
            </p>
            <p className="truncate text-[12px] text-text-secondary">{user.email}</p>
          </div>
        </div>
        <UnreadNotice unread={unread} onNavigate={() => onNavigate?.()} />
        <nav className="flex flex-col gap-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              className="flex items-center rounded-xl px-3.5 py-3 text-[14px] font-medium text-text-primary active:bg-bg-subtle"
            >
              {t.account[link.key]}
              {link.href === "/account/messages" ? <CountPill count={unread.count} /> : null}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => {
            void logoutSession(dispatch).then(() => {
              onNavigate?.();
              router.push("/login");
            });
          }}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-border-default text-[13px] font-semibold text-text-primary active:border-brand-primary active:text-brand-primary"
        >
          {t.account.logout}
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={
          unread.count > 0
            ? `${firstName} — ${format(t.account.unread.badge, { count: String(unread.count) })}`
            : undefined
        }
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-2 rounded-full border border-border-default bg-bg-surface pl-1 pr-3 py-1 hover:border-brand-primary transition-colors cursor-pointer"
      >
        <span className="relative inline-flex shrink-0">
          <UserAvatar user={user} sizeClass="size-8" textClass="text-xs" />
          <NavCountBadge count={unread.count} ariaHidden />
        </span>
        <span className="max-w-28 truncate text-[13px] font-semibold text-text-primary">
          {firstName}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={`text-text-secondary transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-xl border border-border-default bg-bg-surface shadow-lg py-2 z-50"
        >
          <div className="px-3 pb-2 mb-1 border-b border-border-default flex items-center gap-2.5">
            <UserAvatar user={user} sizeClass="size-9" textClass="text-xs" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary truncate">
                {name}
              </p>
              <p className="text-xs text-text-secondary truncate">{user.email}</p>
            </div>
          </div>
          <UnreadNotice unread={unread} onNavigate={() => setOpen(false)} />
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center px-3 py-2 text-sm text-text-primary hover:bg-bg-subtle hover:text-brand-primary"
            >
              {t.account[link.key]}
              {link.href === "/account/messages" ? <CountPill count={unread.count} /> : null}
            </Link>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void logoutSession(dispatch).then(() => {
                router.push("/login");
              });
            }}
            className="w-full text-left px-3 py-2 text-sm text-rose-600 hover:bg-bg-subtle cursor-pointer"
          >
            {t.account.logout}
          </button>
        </div>
      ) : null}
    </div>
  );
}
