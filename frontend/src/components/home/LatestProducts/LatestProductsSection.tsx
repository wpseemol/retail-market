"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useFormatPrice } from "@/components/providers/PriceFormatProvider";
import LatestItemsSidebar from "./LatestItemsSidebar";
import BottomBanners from "./BottomBanners";

interface ProductItem {
    id: number;
    name: string;
    image: string;
    alt: string;
    rating: number;
    currentPrice: number;
    originalPrice: number;
    isNew?: boolean;
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const TAB_DWELL_MS = 4500;

function prefersReducedMotion() {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const tabOptions = [
    "Recent",
    "Best Seller",
    "Top",
    "New Arrivals",
    "Top Rating",
] as const;
type TabOption = (typeof tabOptions)[number];

const showcaseProducts: Record<TabOption, ProductItem[]> = {
    "New Arrivals": [
        {
            id: 101,
            name: 'SAMSUNG Galaxy A7 Lite 8.7" 32GB Android',
            image: "/images/Best Seller Product anather (1).png",
            alt: "Desktop Display Monitor",
            rating: 4,
            currentPrice: 399,
            originalPrice: 54000,
            isNew: true,
        },
        {
            id: 102,
            name: "HP DeskJet 4255e Wireless Printer",
            image: "/images/Best Seller Product anather (2).png",
            alt: "Gaming Laptop Computer",
            rating: 4,
            currentPrice: 409,
            originalPrice: 51600,
            isNew: true,
        },
        {
            id: 103,
            name: "Optoma UHZ35ST Projector",
            image: "/images/Best Seller Product anather (3).png",
            alt: "Front Load Washing Machine",
            rating: 4,
            currentPrice: 199,
            originalPrice: 30000,
            isNew: true,
        },
        {
            id: 104,
            name: "Canon EOS Rebel T7 DSLR Camera",
            image: "/images/Best Seller Product anather (4).png",
            alt: "Red Wireless Headphones",
            rating: 4,
            currentPrice: 379,
            originalPrice: 48000,
            isNew: true,
        },
    ],
    Recent: [
        {
            id: 105,
            name: "Canon EOS Rebel T7 DSLR Camera",
            image: "/images/Best Seller Product anather (4).png",
            alt: "Red Wireless Headphones",
            rating: 4,
            currentPrice: 379,
            originalPrice: 48000,
            isNew: true,
        },
        {
            id: 106,
            name: 'SAMSUNG Galaxy A7 Lite 8.7" 32GB Android',
            image: "/images/Best Seller Product anather (1).png",
            alt: "Desktop Display Monitor",
            rating: 4,
            currentPrice: 399,
            originalPrice: 54000,
            isNew: true,
        },
        {
            id: 107,
            name: "Optoma UHZ35ST Projector",
            image: "/images/Best Seller Product anather (3).png",
            alt: "Front Load Washing Machine",
            rating: 4,
            currentPrice: 199,
            originalPrice: 30000,
            isNew: true,
        },
        {
            id: 108,
            name: "HP DeskJet 4255e Wireless Printer",
            image: "/images/Best Seller Product anather (2).png",
            alt: "Gaming Laptop Computer",
            rating: 4,
            currentPrice: 409,
            originalPrice: 51600,
            isNew: true,
        },
    ],
    "Best Seller": [
        {
            id: 109,
            name: "HP DeskJet 4255e Wireless Printer",
            image: "/images/Best Seller Product anather (2).png",
            alt: "Gaming Laptop Computer",
            rating: 4,
            currentPrice: 409,
            originalPrice: 51600,
            isNew: true,
        },
        {
            id: 110,
            name: "Optoma UHZ35ST Projector",
            image: "/images/Best Seller Product anather (3).png",
            alt: "Front Load Washing Machine",
            rating: 4,
            currentPrice: 199,
            originalPrice: 30000,
            isNew: true,
        },
        {
            id: 111,
            name: 'SAMSUNG Galaxy A7 Lite 8.7" 32GB Android',
            image: "/images/Best Seller Product anather (1).png",
            alt: "Desktop Display Monitor",
            rating: 4,
            currentPrice: 399,
            originalPrice: 54000,
            isNew: true,
        },
        {
            id: 112,
            name: "Canon EOS Rebel T7 DSLR Camera",
            image: "/images/Best Seller Product anather (4).png",
            alt: "Red Wireless Headphones",
            rating: 4,
            currentPrice: 379,
            originalPrice: 48000,
            isNew: true,
        },
    ],
    Top: [
        {
            id: 113,
            name: "Optoma UHZ35ST Projector",
            image: "/images/Best Seller Product anather (3).png",
            alt: "Front Load Washing Machine",
            rating: 4,
            currentPrice: 199,
            originalPrice: 30000,
            isNew: true,
        },
        {
            id: 114,
            name: "Canon EOS Rebel T7 DSLR Camera",
            image: "/images/Best Seller Product anather (4).png",
            alt: "Red Wireless Headphones",
            rating: 4,
            currentPrice: 379,
            originalPrice: 48000,
            isNew: true,
        },
        {
            id: 115,
            name: 'SAMSUNG Galaxy A7 Lite 8.7" 32GB Android',
            image: "/images/Best Seller Product anather (1).png",
            alt: "Desktop Display Monitor",
            rating: 4,
            currentPrice: 399,
            originalPrice: 54000,
            isNew: true,
        },
        {
            id: 116,
            name: "HP DeskJet 4255e Wireless Printer",
            image: "/images/Best Seller Product anather (2).png",
            alt: "Gaming Laptop Computer",
            rating: 4,
            currentPrice: 409,
            originalPrice: 51600,
            isNew: true,
        },
    ],
    "Top Rating": [
        {
            id: 117,
            name: 'SAMSUNG Galaxy A7 Lite 8.7" 32GB Android',
            image: "/images/Best Seller Product anather (1).png",
            alt: "Desktop Display Monitor",
            rating: 5,
            currentPrice: 399,
            originalPrice: 54000,
            isNew: true,
        },
        {
            id: 118,
            name: "HP DeskJet 4255e Wireless Printer",
            image: "/images/Best Seller Product anather (2).png",
            alt: "Gaming Laptop Computer",
            rating: 5,
            currentPrice: 409,
            originalPrice: 51600,
            isNew: true,
        },
        {
            id: 119,
            name: "Optoma UHZ35ST Projector",
            image: "/images/Best Seller Product anather (3).png",
            alt: "Front Load Washing Machine",
            rating: 5,
            currentPrice: 199,
            originalPrice: 30000,
            isNew: true,
        },
        {
            id: 120,
            name: "Canon EOS Rebel T7 DSLR Camera",
            image: "/images/Best Seller Product anather (4).png",
            alt: "Red Wireless Headphones",
            rating: 5,
            currentPrice: 379,
            originalPrice: 48000,
            isNew: true,
        },
    ],
};

function StarRating({ rating }: { rating: number }) {
    return (
        <div
            className="flex items-center gap-1 my-1.5"
            aria-label={`Rating: ${rating} out of 5 stars`}
        >
            {[1, 2, 3, 4, 5].map((star) => (
                <svg
                    key={star}
                    width="13"
                    height="13"
                    viewBox="0 0 20 20"
                    fill={star <= rating ? "#F59E0B" : "none"}
                    stroke="#F59E0B"
                    strokeWidth="1.5"
                    aria-hidden="true"
                >
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                </svg>
            ))}
        </div>
    );
}

export default function LatestProductsSection(_props: {
    content?: import("@/lib/homeBlockDefaults").LatestProductsContent;
} = {}) {
    const formatPrice = useFormatPrice("card");
    const [activeTab, setActiveTab] = useState<TabOption>("New Arrivals");
    const [tabDir, setTabDir] = useState<1 | -1>(1);
    const [paused, setPaused] = useState(false);
    const stageRef = useRef<HTMLDivElement>(null);
    const skipFirstAnim = useRef(true);

    const goToTab = (tab: TabOption, dir?: 1 | -1) => {
        if (tab === activeTab) return;
        const from = tabOptions.indexOf(activeTab);
        const to = tabOptions.indexOf(tab);
        setTabDir(dir ?? (to >= from ? 1 : -1));
        setActiveTab(tab);
    };

    // Auto-loop tabs after dwell time (pauses on hover / reduced motion).
    useEffect(() => {
        if (paused || prefersReducedMotion()) return;
        const id = window.setInterval(() => {
            setTabDir(1);
            setActiveTab((current) => {
                const i = tabOptions.indexOf(current);
                return tabOptions[(i + 1) % tabOptions.length];
            });
        }, TAB_DWELL_MS);
        return () => window.clearInterval(id);
    }, [paused, activeTab]);

    // Tab product enter animation (WAAPI — framer-motion is skipped site-wide).
    useLayoutEffect(() => {
        const stage = stageRef.current;
        if (!stage) return;
        if (skipFirstAnim.current) {
            skipFirstAnim.current = false;
            return;
        }
        stage.getAnimations().forEach((a) => a.cancel());
        if (prefersReducedMotion()) return;

        stage.animate(
            [
                {
                    opacity: 0,
                    transform: `translate3d(${tabDir > 0 ? 24 : -24}px, 8px, 0)`,
                },
                { opacity: 1, transform: "translate3d(0, 0, 0)" },
            ],
            { duration: 400, easing: EASE, fill: "both" },
        );

        stage.querySelectorAll<HTMLElement>("[data-lp-card]").forEach((card, i) => {
            card.getAnimations().forEach((a) => a.cancel());
            card.animate(
                [
                    {
                        opacity: 0,
                        transform: `translate3d(0, ${tabDir > 0 ? 14 : -14}px, 0)`,
                    },
                    { opacity: 1, transform: "translate3d(0, 0, 0)" },
                ],
                {
                    duration: 380,
                    delay: 40 + i * 55,
                    easing: EASE,
                    fill: "both",
                },
            );
        });
    }, [activeTab, tabDir]);

    return (
        <section
            aria-label="Latest Products and Best Sellers Showcase"
            className="w-full py-8 bg-bg-base transition-colors duration-200"
        >
            <div className="container mx-auto">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    <div className="lg:col-span-3 w-full h-full flex flex-col">
                        <LatestItemsSidebar />
                    </div>

                    <div className="lg:col-span-9 w-full flex flex-col justify-between">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 mb-4 border-b border-border-default/60">
                            <div className="relative">
                                <h2 className="text-text-primary text-xl sm:text-2xl font-bold tracking-tight pb-2">
                                    Best Seller Product
                                </h2>
                                <span className="absolute bottom-0 left-0 w-7 h-0.5 bg-brand-primary" />
                            </div>

                            <nav
                                aria-label="Category showcase filter tabs"
                                className="flex items-center gap-4 sm:gap-6 overflow-x-auto pb-1 sm:pb-0 scrollbar-none"
                            >
                                {tabOptions.map((tab) => {
                                    const isActive = activeTab === tab;
                                    return (
                                        <button
                                            key={tab}
                                            type="button"
                                            aria-pressed={isActive}
                                            onClick={() => goToTab(tab)}
                                            className={`text-xs sm:text-sm font-medium transition-colors relative pb-2 whitespace-nowrap cursor-pointer ${
                                                isActive
                                                    ? "text-brand-primary font-semibold"
                                                    : "text-text-secondary hover:text-text-primary"
                                            }`}
                                        >
                                            {tab}
                                            {isActive && (
                                                <span className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-primary" />
                                            )}
                                        </button>
                                    );
                                })}
                            </nav>
                        </div>

                        <div
                            className="relative w-full rounded-xl border border-border-default bg-bg-surface p-4 sm:p-6 shadow-xs overflow-hidden"
                            onMouseEnter={() => setPaused(true)}
                            onMouseLeave={() => setPaused(false)}
                            onFocusCapture={() => setPaused(true)}
                            onBlurCapture={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                    setPaused(false);
                                }
                            }}
                        >
                            <div
                                ref={stageRef}
                                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border-default/50 will-change-transform"
                            >
                                {showcaseProducts[activeTab].map((product) => (
                                    <article
                                        key={`${activeTab}-${product.id}`}
                                        data-lp-card
                                        className="group relative flex flex-col justify-between items-center text-center px-4 py-4 sm:py-0 transition-colors"
                                    >
                                        {product.isNew && (
                                            <div className="self-start -skew-x-12 bg-brand-primary text-white text-2.5 font-bold px-2 py-0.5 rounded-xs tracking-wider mb-2">
                                                <span className="skew-x-12 inline-block">
                                                    NEW
                                                </span>
                                            </div>
                                        )}

                                        <div className="relative w-full h-35 sm:h-40 flex items-center justify-center">
                                            <Image
                                                src={product.image}
                                                alt={product.alt}
                                                fill
                                                sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
                                                className="object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                                            />
                                        </div>

                                        <div className="w-full flex flex-col items-center mt-3">
                                            <StarRating rating={product.rating} />

                                            <h3 className="text-text-primary text-[13px] sm:text-sm font-medium leading-snug line-clamp-2 h-9.5 my-1 group-hover:text-brand-primary transition-colors">
                                                <Link href="/shop">{product.name}</Link>
                                            </h3>

                                            <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold mt-1">
                                                <span className="text-brand-primary">
                                                    {formatPrice(product.currentPrice)}
                                                </span>
                                                <span className="text-[11px] text-text-secondary/80 line-through font-normal">
                                                    {formatPrice(product.originalPrice)}
                                                </span>
                                            </div>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        </div>

                        <BottomBanners />
                    </div>
                </div>
            </div>
        </section>
    );
}
