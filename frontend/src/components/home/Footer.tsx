"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { selectAuthHydrated, selectAuthUser } from "@/store/authSlice";
import { selectSiteChrome } from "@/store/siteChromeSlice";
import { resolveStorefrontHref } from "@/lib/storefrontLinks";
import { useI18n } from "@/components/providers/LocaleProvider";
import { AppStoreBadgeIcon, GooglePlayBadgeIcon } from "@/components/home/StoreBadges";
import { format } from "@/i18n/config";
import { dashboardCtaLabel } from "@/i18n/dashboardCta";
import type { Dictionary } from "@/i18n/dictionaries";

/** Guests hitting /account are bounced to login — link them there directly. */
function guestAwareHref(href: string, loggedIn: boolean): string {
  if (loggedIn) return href;
  if (href === "/account" || href.startsWith("/account/") || href === "/wishlist") {
    return `/login?next=${encodeURIComponent(href)}`;
  }
  return href;
}

interface FooterLink {
    label: string;
    href: string;
    external?: boolean;
}

type FooterLinkKey = keyof Dictionary["footer"]["links"];
type FallbackLink = { key: FooterLinkKey; href: string; external?: boolean };

const findItFastLinks: FallbackLink[] = [
    { key: "laptops", href: "/shop?category=laptops" },
    { key: "cameras", href: "/shop?category=cameras" },
    { key: "smartphones", href: "/shop?category=smartphones" },
    { key: "gaming", href: "/shop?category=gaming" },
    { key: "tvAudio", href: "/shop?category=tv-audio" },
    { key: "gadgets", href: "/shop?category=gadgets" },
    { key: "headphones", href: "/shop?category=headphones" },
    { key: "allStores", href: "/stores" },
];

/** Live chat + tickets live in the account area; logged-out visitors are sent to log in first. */
const SUPPORT_CHAT_HREF = "/account/support";

/** Matches the Customer Care column order in the storefront design. */
const customerCareLinks: FallbackLink[] = [
    { key: "myAccount", href: "/account" },
    { key: "trackOrder", href: "/account/orders" },
    { key: "wishlist", href: "/wishlist" },
    { key: "stores", href: "/stores" },
    { key: "returns", href: "/faq" },
    { key: "support", href: "/contact" },
    { key: "customerService", href: "/contact" },
    { key: "faq", href: "/faq" },
    { key: "becomeSeller", href: "/become-seller" },
    { key: "supportChat", href: SUPPORT_CHAT_HREF },
];

function isFaqHref(href: string): boolean {
    const path = resolveStorefrontHref(href).href.split(/[?#]/)[0];
    return path === "/faq";
}

function isBecomeSellerHref(href: string): boolean {
    const path = resolveStorefrontHref(href).href.split(/[?#]/)[0];
    return path === "/become-seller";
}

/** Keep FAQ + Become a seller on the real pages even if CMS hrefs drift. */
function withRequiredCareLinks(
    links: FooterLink[],
    labels: Dictionary["footer"]["links"],
): FooterLink[] {
    const normalized = links.map((link) => {
        const href = resolveStorefrontHref(link.href).href;
        const label = link.label.trim().toLowerCase();
        if (
            label === "become a seller" ||
            label === labels.becomeSeller.trim().toLowerCase() ||
            /become[- ]?seller/i.test(link.href)
        ) {
            return { ...link, href: "/become-seller" };
        }
        if (
            label === "faq" ||
            label === labels.faq.trim().toLowerCase() ||
            (isFaqHref(link.href) && label.includes("faq"))
        ) {
            return { ...link, href: "/faq" };
        }
        return { ...link, href };
    });

    const next = [...normalized];
    if (!next.some((l) => isFaqHref(l.href) && /faq/i.test(l.label))) {
        next.push({ label: labels.faq, href: "/faq" });
    }
    if (!next.some((l) => isBecomeSellerHref(l.href))) {
        next.push({ label: labels.becomeSeller, href: "/become-seller" });
    }
    if (!next.some((l) => resolveStorefrontHref(l.href).href.split(/[?#]/)[0] === SUPPORT_CHAT_HREF)) {
        next.push({ label: labels.supportChat, href: SUPPORT_CHAT_HREF });
    }
    return next;
}

const FOOTER_SOCIAL = [
    {
        key: "facebook",
        icon: "/icons/fb.svg",
        label: "Facebook",
    },
    {
        key: "twitter",
        icon: "/icons/Twitter X.svg",
        label: "Twitter X",
    },
    {
        key: "youtube",
        icon: "/icons/youtube.svg",
        label: "YouTube",
    },
    {
        key: "linkedin",
        icon: "/icons/linkedIn.svg",
        label: "LinkedIn",
    },
    {
        key: "instagram",
        icon: "/icons/insta.svg",
        label: "Instagram",
    },
] as const;

function localizeLinks(
    links: FallbackLink[],
    labels: Dictionary["footer"]["links"],
): FooterLink[] {
    return links.map(({ key, ...rest }) => ({ ...rest, label: labels[key] }));
}

function FooterNavLink({
    link,
    loggedIn,
}: {
    link: FooterLink;
    loggedIn: boolean;
}) {
    const className =
        "text-text-secondary hover:text-brand-primary text-sm transition-colors";
    const resolved = resolveStorefrontHref(guestAwareHref(link.href, loggedIn));
    const external = link.external || resolved.external;

    if (external) {
        return (
            <a
                href={resolved.href}
                target="_blank"
                rel="noopener noreferrer"
                className={className}
            >
                {link.label}
            </a>
        );
    }

    return (
        <Link href={resolved.href} className={className}>
            {link.label}
        </Link>
    );
}

const weeklySelectedProducts = [
    {
        id: 1,
        title: "Smart Watch for Men Women",
        price: "৳23,640",
        image: "/images/bottom_banner_left_product.png",
    },
    {
        id: 2,
        title: "Apple iPhone 14 Pro Max, 256GB",
        price: "৳106,920",
        image: "/images/Leatest Item (3).png",
    },
    {
        id: 3,
        title: "Surface Laptop Touchscreen",
        price: "৳181,200",
        image: "/images/Deals of The Day product center 1.png",
    },
    {
        id: 4,
        title: "Bearway Super Console x2",
        price: "৳14,160",
        image: "/images/buttom_right_product.png",
    },
    {
        id: 5,
        title: "OneOdio Wired Headphones",
        price: "৳17,880",
        image: "/images/Leatest Item (5).png",
    },
    {
        id: 6,
        title: "Microsoft Surface Pro 9 Tablet",
        price: "৳94,920",
        image: "/images/Deals of The Day product center 4.png",
    },
];

export default function Footer() {
    const currentYear = 2026;
    const chrome = useAppSelector(selectSiteChrome);
    const authUser = useAppSelector(selectAuthUser);
    const authHydrated = useAppSelector(selectAuthHydrated);
    const loggedIn = authHydrated && Boolean(authUser);
    const { t, locale } = useI18n();
    const footer = t.footer;
    const goToDashboard = dashboardCtaLabel(locale);
    const findLinksRaw =
        chrome.nav.footer_find.length > 0
            ? chrome.nav.footer_find
            : localizeLinks(findItFastLinks, footer.links);
    // Always expose /stores in Find It Fast even if CMS nav was seeded without it.
    const findLinks: FooterLink[] = findLinksRaw.some(
        (l) => l.href === "/stores" || l.href.startsWith("/stores?"),
    )
        ? findLinksRaw
        : [
              ...findLinksRaw,
              { label: footer.links.allStores, href: "/stores" },
          ];
    const careLinks = withRequiredCareLinks(
        chrome.nav.footer_care.length > 0
            ? chrome.nav.footer_care
            : localizeLinks(customerCareLinks, footer.links),
        footer.links,
    );
    const logoAlt = format(footer.logoAlt, { name: chrome.siteName });
    const socialItems = FOOTER_SOCIAL.filter(
        (item) => chrome.social[item.key as keyof typeof chrome.social],
    );
    const dashboardHref = resolveStorefrontHref("dashboard").href;

    return (
        <footer className="w-full overflow-x-hidden bg-bg-surface border-t border-border-default pt-12 pb-6 transition-colors duration-200">
            <div className="container mx-auto px-4 sm:px-6">
                {/* ================= Top Section: Brand + Find + Care + Weekly ================= */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 pb-12">
                    {/* Column 1: Brand, Description, Contact, Apps */}
                    <div className="lg:col-span-4 flex flex-col items-start">
                        {/* Dark / Light Mode Logo Toggle */}
                        <Link
                            href="/"
                            className="relative mb-4 inline-block h-12.5 w-45"
                        >
                            <Image
                                src="/logo/niyenin-white.png"
                                alt={logoAlt}
                                fill
                                sizes="180px"
                                className="object-contain object-left dark:hidden"
                            />
                            <Image
                                src="/logo/niyenin-dark.png"
                                alt={logoAlt}
                                fill
                                sizes="180px"
                                className="hidden object-contain object-left dark:block"
                            />
                        </Link>

                        <p className="text-text-secondary text-sm leading-relaxed mb-6 max-w-sm">
                            {chrome.footerBlurb || footer.blurb}
                        </p>

                        {/* Support Contact */}
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 flex items-center justify-center text-brand-primary">
                                <svg
                                    width="36"
                                    height="36"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                                    <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                                </svg>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-brand-primary text-xs font-bold uppercase tracking-wider">
                                    {chrome.footerCallout || footer.callout}
                                </span>
                                <span className="text-text-primary text-[19px] font-bold tracking-tight">
                                    {chrome.footerPhone || "+1(000)000-000"}
                                </span>
                            </div>
                        </div>

                        {/* App Store Buttons */}
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                aria-label={`${footer.getItOn} Google Play`}
                                className="h-10 px-3 bg-black text-white rounded-md flex items-center hover:bg-neutral-800 transition-colors dark:border dark:border-neutral-700"
                            >
                                <GooglePlayBadgeIcon className="h-6 w-auto" />
                            </button>

                            <button
                                type="button"
                                aria-label={`${footer.downloadOn} App Store`}
                                className="h-10 px-3 bg-black text-white rounded-md flex items-center hover:bg-neutral-800 transition-colors dark:border dark:border-neutral-700"
                            >
                                <AppStoreBadgeIcon className="h-6 w-auto" />
                            </button>
                        </div>
                    </div>

                    {/* Column 2: Find It Fast (Col span 2) */}
                    <div className="lg:col-span-2 flex flex-col">
                        <h3 className="text-[#00B207] text-[15px] font-bold uppercase tracking-wider mb-5">
                            {footer.findItFast}
                        </h3>
                        <ul className="flex flex-col gap-3 list-none p-0 m-0">
                            {findLinks.map((link) => (
                                <li
                                    key={
                                        "id" in link &&
                                        typeof link.id === "string"
                                            ? link.id
                                            : link.label
                                    }
                                >
                                    <FooterNavLink link={link} loggedIn={loggedIn} />
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Column 3: Customer Care (Col span 2) */}
                    <div className="lg:col-span-2 flex flex-col">
                        <h3 className="text-[#00B207] text-[15px] font-bold uppercase tracking-wider mb-5">
                            {footer.customerCare}
                        </h3>
                        <ul className="flex flex-col gap-3 list-none p-0 m-0">
                            {careLinks.map((link) => (
                                <li
                                    key={
                                        "id" in link &&
                                        typeof link.id === "string"
                                            ? link.id
                                            : link.label
                                    }
                                >
                                    <FooterNavLink link={link} loggedIn={loggedIn} />
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Column 4: Weekly Selected */}
                    <div className="lg:col-span-4 flex flex-col">
                        <h3 className="text-[#00B207] text-[15px] font-bold uppercase tracking-wider mb-5">
                            {footer.weeklySelected}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
                            {weeklySelectedProducts.map((product) => (
                                <Link
                                    key={product.id}
                                    href="/shop"
                                    className="group flex items-center gap-3"
                                >
                                    <div className="w-16 h-16 shrink-0 rounded-md border border-border-default/60 bg-bg-subtle flex items-center justify-center p-1.5 overflow-hidden">
                                        <Image
                                            src={product.image}
                                            alt={product.title}
                                            width={60}
                                            height={60}
                                            className="object-contain transition-transform duration-300 group-hover:scale-105"
                                        />
                                    </div>
                                    <div className="flex flex-col">
                                        <h4 className="text-text-primary text-[13px] font-medium leading-snug line-clamp-2 group-hover:text-brand-primary transition-colors">
                                            {product.title}
                                        </h4>
                                        <span className="text-text-secondary text-[13px] mt-0.5">
                                            {product.price}
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ================= Bottom Copyright & Icons Bar ================= */}
                <div className="flex w-full min-w-0 flex-col items-stretch gap-4 border-t border-border-default/60 py-5 sm:gap-5 sm:py-6 lg:flex-row lg:items-center lg:justify-between">
                    {/* Copyright */}
                    <div className="flex min-w-0 flex-col items-center gap-1 text-center text-xs leading-relaxed text-text-secondary sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-2 sm:text-[13px] lg:items-start lg:justify-start lg:text-left">
                        <span>
                            {format(footer.copyright, { year: currentYear })}{" "}
                            <strong className="font-semibold text-[#00B207]">
                                {chrome.siteName}
                            </strong>
                            . {footer.rights}
                        </span>
                        <span className="inline-flex items-center gap-2">
                            <Link href="/privacy-policy" className="hover:text-brand-primary">
                                {footer.links.privacy}
                            </Link>
                            <span className="text-border-default" aria-hidden="true">
                                |
                            </span>
                            <Link href="/terms" className="hover:text-brand-primary">
                                {footer.links.terms}
                            </Link>
                            <span className="text-border-default" aria-hidden="true">
                                |
                            </span>
                            <Link href="/faq" className="hover:text-brand-primary">
                                {footer.links.faq}
                            </Link>
                        </span>
                    </div>

                    {/* Social + dashboard CTA + payments — single rows on mobile */}
                    <div className="flex w-full min-w-0 flex-col items-center gap-3 sm:gap-3.5 lg:w-auto lg:flex-row lg:gap-5">
                        <ul className="m-0 flex list-none flex-nowrap items-center justify-center gap-1.5 p-0 sm:gap-2.5">
                            {socialItems.map((item) => {
                                const href =
                                    chrome.social[
                                        item.key as keyof typeof chrome.social
                                    ]!;
                                return (
                                    <li key={item.key} className="shrink-0">
                                        <a
                                            href={href}
                                            target="_blank"
                                            rel="noreferrer"
                                            aria-label={item.label}
                                            title={item.label}
                                            className="inline-flex size-8 items-center justify-center rounded-md text-text-primary opacity-80 transition-transform hover:scale-110 hover:opacity-100 sm:size-9"
                                        >
                                            <Image
                                                src={item.icon}
                                                alt=""
                                                width={18}
                                                height={18}
                                                className="size-4 brightness-0 sm:size-4.5 dark:invert"
                                            />
                                        </a>
                                    </li>
                                );
                            })}
                        </ul>

                        <a
                            href={dashboardHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-text-secondary transition-colors hover:text-brand-primary"
                        >
                            <LayoutDashboard
                                className="size-3.5 shrink-0"
                                strokeWidth={1.75}
                                aria-hidden
                            />
                            {goToDashboard}
                        </a>

                        <div className="flex flex-nowrap items-center justify-center gap-1.5 sm:gap-2">
                            <span className="flex h-5 w-9 shrink-0 items-center justify-center rounded-[3px] bg-[#FF5F00] text-[7px] font-bold italic text-white sm:h-6 sm:w-10 sm:text-2">
                                Master
                            </span>
                            <span className="flex h-5 w-9 shrink-0 items-center justify-center rounded-[3px] bg-[#00AEEF] text-[7px] font-bold text-white sm:h-6 sm:w-10 sm:text-2">
                                AMEX
                            </span>
                            <span className="flex h-5 w-9 shrink-0 items-center justify-center rounded-[3px] bg-[#1A1F71] text-[9px] font-bold italic text-white sm:h-6 sm:w-10 sm:text-2.5">
                                VISA
                            </span>
                            <span className="flex h-5 w-9 shrink-0 items-center justify-center rounded-[3px] bg-[#E55C20] text-1.5 font-bold uppercase tracking-tighter text-white sm:h-6 sm:w-10 sm:text-[7px]">
                                Discover
                            </span>
                            <span className="flex h-5 w-9 shrink-0 items-center justify-center rounded-[3px] bg-[#003087] text-2 font-bold italic text-white sm:h-6 sm:w-10 sm:text-[9px]">
                                PayPal
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
}
