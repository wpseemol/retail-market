"use client";

import Link from "next/link";
import { ExternalLink, Package } from "lucide-react";
import { useI18n } from "@/components/providers/LocaleProvider";
import type { ChatMessageProduct } from "@/lib/chat";
import { formatPrice } from "@/lib/money";

/** Product details inside a conversation: photo, name, price and a link to the product page. */
export default function ChatProductCard({ product }: { product: ChatMessageProduct }) {
  const { t, locale } = useI18n();
  const name = (locale === "bn" && product.name_bn) || product.name;
  const hasOffer = product.compare_at_price !== null && product.compare_at_price > product.price;

  return (
    <Link
      href={`/shop/${product.slug}`}
      className="flex w-full max-w-72 items-center gap-3 rounded-xl border border-border-default bg-bg-surface p-2.5 text-left transition-colors hover:border-brand-primary/60"
    >
      <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border-default bg-bg-subtle text-text-secondary">
        {product.thumbnail?.path ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.thumbnail.path} alt="" className="size-full object-cover" />
        ) : (
          <Package className="size-5" aria-hidden="true" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-sm font-medium leading-snug text-text-primary">{name}</span>
        <span className="flex items-baseline gap-1.5">
          <span className="text-sm font-semibold text-brand-primary">{formatPrice(product.price)}</span>
          {hasOffer ? (
            <span className="text-xs text-text-secondary line-through">{formatPrice(product.compare_at_price ?? 0)}</span>
          ) : null}
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-text-secondary">
          {t.storeChat.thread.viewProduct} <ExternalLink className="size-3" aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
