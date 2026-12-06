"use client";

import Link from "next/link";
import { useState } from "react";
import { LogIn, MessageCircle } from "lucide-react";
import StartChatDialog, { type ChatProductChoice } from "@/components/chat/StartChatDialog";
import { useI18n } from "@/components/providers/LocaleProvider";
import { useAppSelector } from "@/store/hooks";
import { selectAuthUser } from "@/store/authSlice";

const BUTTON =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-border-default bg-bg-subtle px-5 text-sm font-medium text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary";

/**
 * "Chat about this product" for the product details page.
 * The store that sells the product answers; a product without a store goes to support.
 * Chatting needs a login — guests get a login link that returns here.
 */
export default function ProductChatButton({
  product,
  returnTo,
  className = "",
}: {
  product: ChatProductChoice;
  returnTo: string;
  className?: string;
}) {
  const { t } = useI18n();
  const user = useAppSelector(selectAuthUser);
  const [open, setOpen] = useState(false);

  if (!user) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(returnTo)}`}
        className={`${BUTTON} ${className}`}
        title={t.storeChat.loginRequired}
      >
        <LogIn className="size-4" aria-hidden="true" />
        {t.storeChat.buttonLogin}
      </Link>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${BUTTON} ${className}`}>
        <MessageCircle className="size-4" aria-hidden="true" />
        {t.storeChat.buttonProduct}
      </button>
      <StartChatDialog open={open} onOpenChange={setOpen} lockedProduct={product} loginNext={returnTo} />
    </>
  );
}
